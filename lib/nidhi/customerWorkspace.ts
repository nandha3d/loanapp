import 'server-only';

import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { isNidhiCustomerWorkspaceEnabled } from '@/lib/features';
import { normalizeModuleList } from '@/types/modules';
import { resolveNidhiStaffAuthoritiesInTx } from './authority';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE } from './edition';
import { getNidhiWebStaffContext } from './webPolicyActor';

export async function getNidhiCustomerWorkspace(branchId?: string) {
  const profile = getNidhiCustomerProfile();
  if (!profile || !(await isNidhiCustomerWorkspaceEnabled(profile.tenantId))) {
    return { status: 'unavailable' as const };
  }

  const staff = await getNidhiWebStaffContext(branchId);
  if (!staff || staff.tenantId !== profile.tenantId) return { status: 'denied' as const };

  const [company, branch, authority] = await Promise.all([
    prisma.tenant.findFirst({
      where: { id: staff.tenantId, status: 'active', deletedAt: null },
      select: {
        name: true,
        subscription: {
          select: { status: true, enabledModules: true },
        },
      },
    }),
    prisma.branch.findFirst({
      where: { id: staff.branchId, tenantId: staff.tenantId, status: 'active', deletedAt: null },
      select: { id: true, name: true, code: true },
    }),
    resolveNidhiStaffAuthoritiesInTx(prisma, staff),
  ]);
  const subscription = company?.subscription;
  if (!company || !branch || subscription?.status !== 'active' ||
      !normalizeModuleList(subscription.enabledModules).includes(NIDHI_APP_TYPE)) {
    return { status: 'denied' as const };
  }

  return {
    status: 'ready' as const,
    staff,
    workspace: {
      mode: profile.workspace,
      companyName: company.name,
      activeBranch: branch,
      businessDate: formatBusinessDate(new Date()),
      role: staff.role,
      financialAuthority: { reviewer: authority.reviewerRole, teller: authority.isTeller },
      capabilities: {
        viewDashboard: true as const,
        viewMembers: true as const,
        viewShares: true as const,
        viewDeposits: true as const,
        viewLending: true as const,
        viewCollections: true as const,
        viewTeller: true as const,
        viewFinance: true as const,
        viewGovernance: true as const,
        manageProfile: true as const,
        adminStaff: staff.role === 'superadmin',
        adminCompany: staff.role === 'superadmin',
      },
      productionFinancialExecution: false as const,
    },
  };
}
