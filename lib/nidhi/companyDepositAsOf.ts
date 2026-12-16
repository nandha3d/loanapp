import { Prisma, type PrismaClient } from '@prisma/client';
import { NIDHI_APP_TYPE } from './edition';
import { formatPaise, parsePaise } from './regulatory/clauseEvaluators';

type DbLike = PrismaClient | Prisma.TransactionClient;

/**
 * Computes company-wide deposit liability across ALL active branches of the tenant
 * as of `asOfIso` without duplicating branch entries and without inventing zeros
 * when active deposit contracts lack posted historical ledger coverage.
 */
export async function computeCompanyDepositsAsOfDateInTx(
  db: DbLike,
  tenantId: string,
  asOfIso: string,
): Promise<{
  asOfDate: string;
  totalDepositsPaise: bigint;
  totalDepositsFormatted: string;
  complete: boolean;
  incompleteReason: string | null;
  branchBreakdown: Array<{
    branchId: string;
    branchCode: string;
    branchName: string;
    principalFormatted: string;
    accountCount: number;
  }>;
}> {
  const asOfDt = new Date(`${asOfIso}T00:00:00.000Z`);
  const branches = await db.branch.findMany({
    where: { tenantId, status: 'active', deletedAt: null },
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  });
  if (branches.length === 0) {
    return {
      asOfDate: asOfIso,
      totalDepositsPaise: BigInt(0),
      totalDepositsFormatted: '0.00',
      complete: false,
      incompleteReason: 'NO_ACTIVE_BRANCHES',
      branchBreakdown: [],
    };
  }

  const branchIds = branches.map((b) => b.id);
  const [accounts, contributions, settlements, ledgerDaysByBranch] = await Promise.all([
    db.nidhiDepositAccount.findMany({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: { in: branchIds },
        approvedAt: { not: null },
        openedOn: { lte: asOfDt },
        status: { notIn: ['DRAFT', 'SUBMITTED', 'RETURNED', 'REJECTED', 'cancelled', 'CANCELLED', 'rejected'] },
      },
      select: { id: true, branchId: true },
    }),
    db.nidhiDepositContribution.findMany({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: { in: branchIds },
        valueDate: { lte: asOfDt },
        event: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          OR: [
            { reversal: { is: null } },
            { reversal: { is: { tenantId, appType: NIDHI_APP_TYPE, businessDate: { gt: asOfDt } } } },
          ],
        },
      },
      select: { branchId: true, accountId: true, amount: true },
    }),
    db.nidhiDepositSettlement.findMany({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: { in: branchIds },
        status: { in: ['PAYMENT_PENDING', 'PAID', 'CLOSED', 'UNCLAIMED'] },
        liabilityEventId: { not: null },
        businessDate: { lte: asOfDt },
      },
      select: { branchId: true, accountId: true, fundedPrincipal: true },
    }),
    db.nidhiLedgerDay.findMany({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: { in: branchIds },
        businessDate: { lte: asOfDt },
      },
      select: { branchId: true },
      distinct: ['branchId'],
    }),
  ]);

  const settledMap = new Map<string, bigint>();
  for (const s of settlements) {
    settledMap.set(
      s.accountId,
      (settledMap.get(s.accountId) ?? BigInt(0)) + parsePaise(s.fundedPrincipal.toFixed(2)),
    );
  }

  const branchTotals = new Map<string, bigint>();
  const branchAccounts = new Map<string, Set<string>>();
  for (const branch of branches) {
    branchTotals.set(branch.id, BigInt(0));
    branchAccounts.set(branch.id, new Set());
  }

  const contribByAccount = new Map<string, { branchId: string; total: bigint }>();
  for (const c of contributions) {
    const prev = contribByAccount.get(c.accountId) ?? { branchId: c.branchId, total: BigInt(0) };
    contribByAccount.set(c.accountId, {
      branchId: c.branchId,
      total: prev.total + parsePaise(c.amount.toFixed(2)),
    });
  }

  for (const acc of accounts) {
    const contribPaise = contribByAccount.get(acc.id)?.total ?? BigInt(0);
    const settledPaise = settledMap.get(acc.id) ?? BigInt(0);
    const netPaise = contribPaise - settledPaise;
    if (netPaise > BigInt(0)) {
      branchTotals.set(acc.branchId, (branchTotals.get(acc.branchId) ?? BigInt(0)) + netPaise);
      branchAccounts.get(acc.branchId)?.add(acc.id);
    }
  }

  const ledgerCoveredBranches = new Set(ledgerDaysByBranch.map((l) => l.branchId));
  const missingCoverage =
    accounts.length > 0 &&
    branches.some((b) => accounts.some((a) => a.branchId === b.id) && !ledgerCoveredBranches.has(b.id));

  let totalDepositsPaise = BigInt(0);
  const branchBreakdown = branches.map((b) => {
    const paise = branchTotals.get(b.id) ?? BigInt(0);
    totalDepositsPaise += paise;
    return {
      branchId: b.id,
      branchCode: b.code ?? b.id.slice(0, 6),
      branchName: b.name,
      principalFormatted: formatPaise(paise),
      accountCount: branchAccounts.get(b.id)?.size ?? 0,
    };
  });

  return {
    asOfDate: asOfIso,
    totalDepositsPaise,
    totalDepositsFormatted: formatPaise(totalDepositsPaise),
    complete: !missingCoverage,
    incompleteReason: missingCoverage ? 'MISSING_BRANCH_HISTORICAL_LEDGER' : null,
    branchBreakdown,
  };
}
