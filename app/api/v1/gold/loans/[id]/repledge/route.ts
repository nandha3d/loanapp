import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { getSetting } from '@/lib/tenant';
import { writeAudit } from '@/lib/audit';

// Bank repledge — re-pledge the gold to a bank for liquidity. List + create.
async function findLoan(id: string, ctx: { tenantId: string; appType: string; branchId: string | null; role: string; userId: string }) {
  if (ctx.appType !== 'goldloan') return null;
  return prisma.loan.findFirst({
    where: { id, deletedAt: null, tenantId: ctx.tenantId, appType: ctx.appType, ...scopedBranchWhere(ctx) },
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  if (!['admin', 'superadmin', 'developer'].includes(auth.context.role)) return fail('Forbidden', 403);
  const { id } = await params;
  const loan = await findLoan(id, auth.context);
  if (!loan) return fail('Loan not found', 404);
  const rows = await prisma.bankRepledge.findMany({
    where: { tenantId: auth.context.tenantId, loanId: loan.id },
    orderBy: { bankDate: 'desc' },
  });
  return ok({ repledges: rows });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);
  const { id } = await params;
  const loan = await findLoan(id, ctx);
  if (!loan) return fail('Loan not found', 404);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Invalid request', 400);
  const { tenantId, userId } = ctx;
  const controlled = await getSetting(tenantId, 'gold_bank_custody', '0') === '1';
  const referenceNo = String(body.referenceNo ?? '').trim();
  if (referenceNo.length > 190 || (controlled && !referenceNo)) return fail('Invalid request', 400);
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM loans WHERE id = ${id} AND tenant_id = ${tenantId} FOR UPDATE`;
    const current = await tx.loan.findFirst({
      where: { id, tenantId, appType: ctx.appType, branchId: loan.branchId, customerId: loan.customerId, deletedAt: null },
      include: { goldCollateral: true },
    });
    if (!current || !['active', 'overdue', 'npa'].includes(current.status)) return fail('Conflict', 409);
    const scope = { tenantId, loanId: id };
    if (body.action === 'bank_return') {
      if (!controlled || !['superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);
      if (typeof body.repledgeId !== 'string') return fail('Invalid request', 400);
      const row = await tx.bankRepledge.findFirst({ where: { ...scope, id: body.repledgeId, status: 'active' } });
      if (!row) return fail('Conflict', 409);
      const maker = await tx.auditLog.findFirst({
        where: { tenantId, entityType: 'bank_repledge', entityId: row.id, action: 'custody_out' },
      });
      if (!maker?.userId || maker.userId === userId) return fail('Forbidden', 403);
      await tx.bankRepledge.update({ where: { id: row.id }, data: { status: 'released' } });
      await writeAudit({ tenantId, userId, entityType: 'bank_repledge', entityId: row.id,
        action: 'custody_return', newValue: { loanId: id, referenceNo } }, tx);
      return ok({ id: row.id, status: 'released' });
    }
    const bankName = String(body.bankName ?? '').trim();
    const bankDate = body.bankDate ? new Date(body.bankDate) : new Date();
    const amount = Number(body.amountGivenByBank ?? 0);
    const rate = body.interestRate != null ? Number(body.interestRate) : null;
    const fee = Number(body.processingFee ?? 0);
    if (!bankName || bankName.length > 190 || !Number.isFinite(bankDate.getTime()) ||
        ![amount, rate ?? 0, fee].every(n => Number.isFinite(n) && n >= 0) ||
        (controlled && !amount) || amount >= 1e12 || fee >= 1e10 || (rate ?? 0) >= 1000) return fail('Invalid request', 400);
    const col = current.goldCollateral;
    if (controlled && (!col || col.releaseStatus !== 'pledged' || col.tenantId !== tenantId ||
        col.customerId !== loan.customerId || col.branchId !== loan.branchId ||
        await tx.bankRepledge.findFirst({ where: { ...scope, OR: [{ status: 'active' }, { referenceNo }] } }))) {
      return fail('Conflict', 409);
    }
    const row = await tx.bankRepledge.create({
      data: { ...scope, bankName, bankDate, referenceNo: referenceNo || null, amountGivenByBank: amount,
        interestRate: rate, processingFee: fee, staffName: body.staffName ?? null },
    });
    await writeAudit({ tenantId, userId, action: 'gold_repledge', entityType: 'loan', entityId: id,
      newValue: { bankName, amount: row.amountGivenByBank, repledgeId: row.id } }, tx);
    await writeAudit({ tenantId, userId, action: 'custody_out', entityType: 'bank_repledge', entityId: row.id,
      newValue: { loanId: id, packetNo: col?.packetNo, referenceNo } }, tx);
    return ok(row);
  });
}
