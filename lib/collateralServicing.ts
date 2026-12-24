import type { Prisma } from '@prisma/client';
import { writeAudit } from '@/lib/audit';
import { loanAccessWhere } from '@/lib/loanPolicy';

type Actor = Parameters<typeof loanAccessWhere>[0] & { userId: string };
type Action = { kind: 'property' } | { kind: 'product'; status: unknown; reason: unknown };

export async function serviceCollateral(
  tx: Prisma.TransactionClient, actor: Actor, loanId: string, action: Action,
) {
  const { tenantId, userId, appType } = actor;
  const loan = await tx.loan.findFirst({
    where: { id: loanId, ...loanAccessWhere(actor) },
    select: { branchId: true, customerId: true, status: true, closedAt: true },
  });
  if (!loan) return 'missing';
  const where = { tenantId, branchId: loan.branchId, customerId: loan.customerId, loanId };
  const audit = { tenantId, userId, entityType: 'loan', entityId: loanId };

  if (action.kind === 'property') {
    const collateral = await tx.propertyCollateral.findFirst({ where });
    if (!collateral) return 'missing';
    if (loan.status !== 'closed' || !loan.closedAt || collateral.mortgageStatus !== 'mortgaged') return 'blocked';
    const update = await tx.propertyCollateral.updateMany({
      where: {
        ...where, mortgageStatus: 'mortgaged', releasedAt: null,
        loan: { tenantId, appType, status: 'closed', closedAt: { not: null } },
      },
      data: { mortgageStatus: 'released', releasedAt: new Date(), releasedBy: userId },
    });
    if (!update.count) return 'blocked';
    await writeAudit({ ...audit, action: 'property_release', newValue: { status: 'released', appType } }, tx);
    return 'released';
  }

  const item = await tx.productFinanceItem.findFirst({ where });
  if (!item) return 'missing';
  const { status, reason } = action;
  if ((status !== 'active' && status !== 'repossessed') || typeof reason !== 'string') return 'invalid';
  if (item.repossessionStatus === status) return status;
  const update = await tx.productFinanceItem.updateMany({
    where: { ...where, repossessionStatus: item.repossessionStatus, loan: { tenantId, appType } },
    data: {
      repossessionStatus: status,
      repossessedAt: status === 'repossessed' ? new Date() : null,
      ...(status === 'repossessed' ? { repossessionReason: reason.trim() || null } : {}),
    },
  });
  if (!update.count) return 'blocked';
  await writeAudit({
    ...audit, action: status === 'repossessed' ? 'product_repossession' : 'product_activate',
    newValue: { status, reason, appType },
  }, tx);
  return status;
}
