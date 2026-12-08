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
  const [members, fixedDeposits, recurringDeposits, queues] = await Promise.all([
    prisma.nidhiMemberProfile.count({
      where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
    }),
    prisma.nidhiDepositAccount.count({ where: { ...deposits, kind: 'FD' } }),
    prisma.nidhiDepositAccount.count({ where: { ...deposits, kind: 'RD' } }),
    getNidhiOperationalQueueCounts(scope),
  ]);
  return { members, fixedDeposits, recurringDeposits, queues };
}
