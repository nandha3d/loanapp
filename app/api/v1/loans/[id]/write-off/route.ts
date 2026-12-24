import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { writeAudit } from '@/lib/audit';
import { getSetting } from '@/lib/tenant';
import { startOfBusinessDayUtc } from '@/lib/businessTime';
import { loanAccessWhere } from '@/lib/loanPolicy';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { ok, fail } from '@/lib/api/v1-envelope';
import { assertNpaAccess, NpaServiceError } from '@/lib/npa/npaService';
import { calculateProvisioning } from '@/lib/npa/provisioningCalculator';

// Risk classification only. Preserve the receivable, repayments and collateral.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  const { tenantId, userId } = ctx;
  const { id } = await params;
  try {
    await assertNpaAccess(ctx);
    if (ctx.appType === 'chitfunds' || await getSetting(tenantId, 'npa_write_off_enabled', '0') !== '1') {
      return fail('Forbidden', 403);
    }
    const body = await req.json().catch(() => null);
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!reason || reason.length > 500) return fail('Invalid request', 400);
    return await prisma.$transaction(async tx => {
      const scope = { id, ...loanAccessWhere(ctx), deletedAt: null };
      const loan = await tx.loan.findFirst({ where: scope });
      if (!loan) return fail('Not found', 404);
      if (loan.createdById === userId) return fail('Forbidden', 403);
      const outstanding = loan.totalPayable.minus(loan.totalCollected);
      if (loan.status !== 'npa' || loan.npaStatus !== 'loss' || outstanding.lte(0)) return fail('Conflict', 409);
      const snapshotDate = startOfBusinessDayUtc();
      const category = 'written_off';
      const provision = calculateProvisioning(category, outstanding.toNumber(), loan.isSecured ?? false);
      const amounts = { provisioningRate: provision.rate, provisioningAmount: provision.amount };
      const updated = await tx.loan.updateMany({
        where: { ...scope, status: 'npa', npaStatus: 'loss', totalCollected: loan.totalCollected, totalPayable: loan.totalPayable },
        data: { status: category, npaStatus: category, npaSubCategory: null, lastNpaReviewDate: snapshotDate,
          npaUpgradeEligible: false, provisioningCategory: category, ...amounts },
      });
      if (updated.count !== 1) return fail('Conflict', 409);
      await tx.npaHistory.create({ data: {
        tenantId, loanId: id, customerId: loan.customerId, fromCategory: 'loss', toCategory: category,
        outstandingAmt: outstanding, daysOverdue: loan.npaDaysOverdue ?? 0, triggeredBy: 'manual_admin',
        triggeredById: userId, notes: reason, ...amounts,
      } });
      const snapshot = { tenantId, loanId: id, snapshotDate, category, outstandingAmt: outstanding,
        provisioningRate: provision.rate, provisioningAmt: provision.amount, isSecured: loan.isSecured ?? false };
      await tx.loanProvisioning.upsert({
        where: { loanId_snapshotDate: { loanId: id, snapshotDate } }, create: snapshot, update: snapshot,
      });
      await writeAudit({ tenantId, userId, action: 'write_off', entityType: 'loan', entityId: id,
        oldValue: { status: loan.status, category: loan.npaStatus }, newValue: { status: category, reason } }, tx);
      return ok({ id, status: category, ...amounts });
    });
  } catch (err) {
    if (err instanceof NpaServiceError) return fail(err.message, err.status);
    return fail('Write-off failed', 500);
  }
}
