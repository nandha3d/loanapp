import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import type { Prisma } from '@prisma/client';
import { getSetting } from '@/lib/tenant';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { writeAudit } from '@/lib/audit';
import { getGoldConfig } from '@/lib/gold/settings';
import { computeServicing, monthsCoveredByPayment, advanceByMonths } from '@/lib/gold/servicing';
import { applyPartPayment, type PartialMonthRule } from '@/lib/gold/pledgeInterest';

// Gold pledge servicing: interest payment, part-payment, redemption. Reuses the
// generic Payment record (paymentType) + collateral servicing columns. All
// money math comes from lib/gold (no ad-hoc recompute, no hardcode).

async function loadPledge(
  id: string,
  ctx: { tenantId: string; appType: string; branchId: string | null; role: string; userId: string },
) {
  if (ctx.appType !== 'goldloan') return null;
  const loan = await prisma.loan.findFirst({
    where: { id, deletedAt: null, tenantId: ctx.tenantId, appType: ctx.appType, ...scopedBranchWhere(ctx) },
  });
  if (!loan) return null;
  const collateral = await prisma.goldLoanCollateral.findUnique({ where: { loanId: loan.id } });
  return { loan, collateral };
}

function rule(config: any): PartialMonthRule {
  return config?.processingFeePercentageBased === true ? 'full' : 'full'; // default full-month
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  const { id } = await params;

  const pledge = await loadPledge(id, ctx);
  if (!pledge) return fail('Pledge not found', 404);
  const { loan, collateral } = pledge;

  const config = await getGoldConfig(ctx.tenantId);
  const ratePercent = config.goldInterestPercent ?? 0;
  const outstanding = Number(collateral?.outstandingPrincipal ?? loan.principal);
  const paidUpto = collateral?.interestPaidUpto ?? loan.startDate;

  const summary = computeServicing({
    outstandingPrincipal: outstanding,
    monthlyRatePercent: ratePercent,
    interestPaidUpto: new Date(paidUpto),
    now: new Date(),
    rule: rule(config),
  });

  const payments = await prisma.payment.findMany({
    where: { loanId: loan.id, paymentType: { in: ['interest', 'part', 'redemption'] } },
    orderBy: { paymentDate: 'desc' },
  });

  const controlled = await getSetting(ctx.tenantId, 'gold_bank_custody', '0') === '1';
  const active = controlled ? await prisma.bankRepledge.findMany({
    where: { tenantId: ctx.tenantId, loanId: loan.id, status: 'active' },
    select: { id: true, bankName: true, referenceNo: true, amountGivenByBank: true },
  }) : [];
  const canManage = ['admin', 'superadmin', 'developer'].includes(ctx.role);
  const bankCustody = controlled && canManage ? await Promise.all(active.map(async row => {
    const maker = await prisma.auditLog.findFirst({ where: { tenantId: ctx.tenantId,
      entityType: 'bank_repledge', entityId: row.id, action: 'custody_out' } });
    return { ...row, canReturn: !!maker?.userId && maker.userId !== ctx.userId &&
      ['superadmin', 'developer'].includes(ctx.role) };
  })) : [];
  return ok({
    canManage, bankCustody, canRelease: canManage && !active.length && collateral?.releaseStatus !== 'released',
    canRepledge: controlled && canManage && !active.length && collateral?.releaseStatus === 'pledged',
    custodyEnabled: controlled,
    loanId: loan.id,
    loanCode: loan.loanCode,
    status: loan.status,
    ratePercent,
    interestPaidUpto: paidUpto,
    ...summary,
    payments,
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');
  const amount = Number(body.amount) || 0;
  const paymentMode = String(body.paymentMode || 'cash');
  const paidOn = body.paidOn ? new Date(body.paidOn) : new Date();
  if (!['interest', 'part', 'redeem', 'takeover'].includes(action)) {
    return fail('action must be interest | part | redeem | takeover', 400);
  }

  const pledge = await loadPledge(id, ctx);
  if (!pledge) return fail('Pledge not found', 404);
  const { loan, collateral } = pledge;
  if (!['active', 'overdue', 'npa'].includes(loan.status) || collateral?.releaseStatus === 'released') return fail('Pledge already closed', 409);

  const config = await getGoldConfig(ctx.tenantId);
  const ratePercent = config.goldInterestPercent ?? 0;
  const outstanding = Number(collateral?.outstandingPrincipal ?? loan.principal);
  const paidUpto = new Date(collateral?.interestPaidUpto ?? loan.startDate);
  const summary = computeServicing({
    outstandingPrincipal: outstanding,
    monthlyRatePercent: ratePercent,
    interestPaidUpto: paidUpto,
    now: paidOn,
    rule: rule(config),
  });

  const controlled = await getSetting(ctx.tenantId, 'gold_bank_custody', '0') === '1';
  if (!Number.isFinite(paidOn.getTime())) return fail('Invalid request', 400);
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw`SELECT id FROM loans WHERE id = ${id} AND tenant_id = ${ctx.tenantId} FOR UPDATE`;
    const current = await tx.loan.findFirst({ where: { id, tenantId: ctx.tenantId, appType: ctx.appType,
      branchId: loan.branchId, customerId: loan.customerId, deletedAt: null, status: loan.status },
      include: { goldCollateral: true } });
    if (!current || current.updatedAt.getTime() !== loan.updatedAt.getTime() ||
        current.goldCollateral?.updatedAt.getTime() !== collateral?.updatedAt.getTime() ||
        (collateral && (collateral.tenantId !== loan.tenantId || collateral.customerId !== loan.customerId ||
          collateral.branchId !== loan.branchId))) return fail('Conflict', 409);
    if (controlled && ['redeem', 'takeover'].includes(action) &&
        await tx.bankRepledge.findFirst({ where: { tenantId: ctx.tenantId, loanId: id, status: 'active' } })) {
      return fail('Conflict', 409);
    }
    const ensureCollateral = async () => {
      // A pre-existing pledge may have no servicing row yet — create a thin one.
      if (collateral) return collateral;
      return tx.goldLoanCollateral.create({
        data: {
          tenantId: ctx.tenantId, branchId: loan.branchId, loanId: loan.id, customerId: loan.customerId,
          grossWeightGrams: 0, netWeightGrams: 0, purityKarat: '22K',
          outstandingPrincipal: outstanding, interestPaidUpto: paidUpto,
        },
      });
    };

    if (action === 'interest') {
      if (amount <= 0) return fail('amount required', 400);
      const monthsPaid = monthsCoveredByPayment(amount, summary.monthlyInterest);
      const newUpto = advanceByMonths(paidUpto, monthsPaid);
      await tx.payment.create({
        data: { tenantId: ctx.tenantId, loanId: loan.id, amount, paymentMode, paymentType: 'interest', paymentDate: paidOn },
      });
      const col = await ensureCollateral();
      await tx.goldLoanCollateral.update({ where: { id: col.id }, data: { interestPaidUpto: newUpto } });
      await writeAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: 'gold_interest', entityType: 'loan', entityId: loan.id, newValue: { amount, monthsPaid } }, tx);
      return ok({ recorded: 'interest', amount, interestPaidUpto: newUpto });
    }

    if (action === 'part') {
      if (amount <= 0) return fail('amount required', 400);
      const newOutstanding = applyPartPayment(outstanding, amount);
      await tx.payment.create({
        data: { tenantId: ctx.tenantId, loanId: loan.id, amount, paymentMode, paymentType: 'part', paymentDate: paidOn },
      });
      const col = await ensureCollateral();
      await tx.goldLoanCollateral.update({ where: { id: col.id }, data: { outstandingPrincipal: newOutstanding } });
      await writeAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: 'gold_part_payment', entityType: 'loan', entityId: loan.id, newValue: { amount, newOutstanding } }, tx);
      return ok({ recorded: 'part', amount, outstandingPrincipal: newOutstanding });
    }

    const col = await ensureCollateral();
    const redeem = action === 'redeem';
    if (redeem) {
      await tx.payment.create({
        data: { tenantId: ctx.tenantId, loanId: id, amount: summary.redemptionAmount,
          paymentMode, paymentType: 'redemption', paymentDate: paidOn },
      });
    }
    await tx.goldLoanCollateral.update({
      where: { id: col.id },
      data: { releaseStatus: 'released', releasedAt: paidOn,
        ...(redeem ? { outstandingPrincipal: 0, interestPaidUpto: paidOn } : {}) },
    });
    await tx.loan.update({ where: { id }, data: { status: 'closed', closedAt: paidOn,
      closureType: redeem ? 'redeemed' : 'taken_over' } });
    await writeAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: redeem ? 'gold_redeem' : 'gold_takeover',
      entityType: 'loan', entityId: id, newValue: { packetNo: col.packetNo,
        ...(redeem ? { redeemAmount: summary.redemptionAmount } : {}) } }, tx);
    return ok(redeem ? { recorded: 'redemption', amount: summary.redemptionAmount, status: 'closed' }
      : { recorded: 'takeover', status: 'closed' });
  });
}
