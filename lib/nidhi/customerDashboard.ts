import 'server-only';

import { getUserModulesForBranch } from '@/lib/branch';
import prisma from '@/lib/db';
import { getNidhiOperationalQueueCounts } from './approvals';
import type { getNidhiCustomerWorkspace } from './customerWorkspace';
import { NIDHI_APP_TYPE } from './edition';

type CustomerWorkspace = Extract<Awaited<ReturnType<typeof getNidhiCustomerWorkspace>>, { status: 'ready' }>;

export async function getNidhiCustomerBranches({ staff, workspace }: CustomerWorkspace) {
  if (staff.role !== 'superadmin') return [workspace.activeBranch];
  const branches = await prisma.branch.findMany({
    where: { tenantId: staff.tenantId, superadminId: staff.userId, status: 'active', deletedAt: null },
    select: { id: true, name: true, code: true },
    orderBy: { name: 'asc' },
  });
  const eligible = await Promise.all(branches.map(async (branch) => {
    const modules = await getUserModulesForBranch(staff.userId, branch.id, staff.role, staff.appType);
    return modules.includes(NIDHI_APP_TYPE) ? branch : null;
  }));
  const list = eligible.filter((branch) => branch !== null);
  return list.length > 0 ? list : [workspace.activeBranch];
}

export async function getNidhiCustomerDashboard({ staff, workspace }: CustomerWorkspace) {
  if (!workspace.financialAuthority.reviewer || staff.role === 'agent') return null;
  const scope = { tenantId: staff.tenantId, appType: staff.appType, branchId: staff.branchId };
  const deposits = { ...scope, status: 'active' };
  const bizDate = new Date(workspace.businessDate + 'T00:00:00Z');
  const dueSoonEnd = new Date(bizDate.getTime() + 30 * 86_400_000);

  const [
    members,
    fixedDeposits,
    recurringDeposits,
    queues,
    depositSum,
    securedLoans,
    maturingSoonCount,
    openTeller,
    recentAudit,
  ] = await Promise.all([
    prisma.nidhiMemberProfile.count({
      where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
    }),
    prisma.nidhiDepositAccount.count({ where: { ...deposits, kind: 'FD' } }),
    prisma.nidhiDepositAccount.count({ where: { ...deposits, kind: 'RD' } }),
    getNidhiOperationalQueueCounts(scope),
    prisma.nidhiDepositAccount.aggregate({
      where: deposits,
      _sum: { contractedAmount: true },
    }),
    prisma.nidhiSecuredLoan.findMany({
      where: scope,
      select: { loanId: true },
    }),
    prisma.nidhiDepositAccount.count({
      where: { ...deposits, maturityDate: { gte: bizDate, lte: dueSoonEnd } },
    }),
    prisma.nidhiTellerSession.findFirst({
      where: { ...scope, status: { in: ['OPEN', 'EXCEPTION_REVIEW'] } },
      orderBy: { openedAt: 'desc' },
      select: { status: true, openingBalance: true, derivedExpectedClosing: true, businessDate: true },
    }),
    prisma.auditLog.findMany({
      where: { tenantId: staff.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, action: true, entityType: true, createdAt: true },
    }),
  ]);

  const loanIds = securedLoans.map((row) => row.loanId);
  const loans = loanIds.length > 0
    ? await prisma.loan.findMany({
        where: { ...scope, id: { in: loanIds }, deletedAt: null },
        select: { principal: true, status: true },
      })
    : [];

  let loanOutstanding = 0;
  let overdueLoansCount = 0;
  for (const row of loans) {
    if (['active', 'disbursed', 'overdue'].includes(row.status)) {
      loanOutstanding += Number(row.principal ?? 0);
    }
    if (row.status === 'overdue') overdueLoansCount += 1;
  }

  return {
    members,
    fixedDeposits,
    recurringDeposits,
    queues,
    depositLiability: depositSum._sum?.contractedAmount?.toFixed(2) ?? '0.00',
    loanOutstanding: loanOutstanding.toFixed(2),
    overdueLoansCount,
    maturingSoonCount,
    tellerSession: openTeller
      ? {
          status: openTeller.status,
          availableCash: (Number(openTeller.derivedExpectedClosing) > 0
            ? openTeller.derivedExpectedClosing
            : openTeller.openingBalance).toFixed(2),
          businessDate: openTeller.businessDate.toISOString().slice(0, 10),
        }
      : null,
    recentAudit: recentAudit.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
