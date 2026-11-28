import prisma from '@/lib/db';
import { getSuperadminBranches, getUserModulesForBranch } from '@/lib/branch';
import { getSubscription, getTenantSubscriptionAccessState } from '@/lib/subscription';
import { isModuleKey, normalizeModuleList, type ModuleKey } from '@/types/modules';
import { effectivePlayCapabilities, isPlayCapability, playPolicy, type PlayCapability } from './policy';
import type { PlayStaffAccount } from './session';

export type PlayWorkspace = {
  appType: ModuleKey;
  branchId: string;
  branchName: string;
  capabilities: PlayCapability[];
};

export async function getPlayWorkspaces(account: PlayStaffAccount): Promise<PlayWorkspace[]> {
  if (!playPolicy.capabilities.size || account.customRoleId || account.staffPermissions) return [];
  const { id, tenantId, role } = account;
  const optIn = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: 'play_staff_enabled' } },
    select: { value: true },
  });
  if (optIn?.value !== 'true') return [];

  const subscription = await getSubscription(tenantId);
  if (getTenantSubscriptionAccessState(subscription).blocked) return [];
  const licensed = normalizeModuleList(subscription?.enabledModules)
    .filter((appType) => playPolicy.capabilities.has(appType));
  if (!licensed.length) return [];

  const approvals = await prisma.playStaffVerification.findMany({
    where: { tenantId, appType: { in: licensed }, status: 'verified', validUntil: { gt: new Date() } },
    select: { appType: true, capabilities: true },
  });
  const verified = new Map(approvals.map((row) => [
    row.appType, Array.isArray(row.capabilities) ? row.capabilities.filter(isPlayCapability) : [],
  ]));
  if (!verified.size) return [];

  const assignments = role === 'superadmin'
    ? await getSuperadminBranches(tenantId, id)
    : account.branchId
      ? await prisma.branch.findMany({
        where: { id: account.branchId, tenantId, status: 'active', deletedAt: null },
        select: { id: true, name: true, enabledModules: true },
      })
      : [];
  const activeBranches = await prisma.branch.findMany({
    where: { id: { in: assignments.map((branch) => branch.id) }, tenantId, status: 'active', deletedAt: null },
    select: { id: true },
  });
  const active = new Set(activeBranches.map((branch) => branch.id));

  const grouped = await Promise.all(assignments.filter((branch) => active.has(branch.id)).map(async (branch) => {
    const assigned = role === 'superadmin'
      ? normalizeModuleList(branch.enabledModules)
      : await getUserModulesForBranch(id, branch.id, role, account.appType);
    return assigned.flatMap((appType) => {
      if (!licensed.includes(appType) || (role === 'agent' && appType !== account.appType)) return [];
      const capabilities = effectivePlayCapabilities(appType, role, verified.get(appType) ?? []);
      return capabilities.length ? [{ appType, branchId: branch.id, branchName: branch.name, capabilities }] : [];
    });
  }));
  return grouped.flat();
}

export function findPlayWorkspace(request: Request, workspaces: readonly PlayWorkspace[]) {
  const appType = request.headers.get('x-app-type');
  const branchId = request.headers.get('x-branch-id');
  if (!isModuleKey(appType) || !branchId || branchId === 'all') return undefined;
  return workspaces.find((item) => item.appType === appType && item.branchId === branchId);
}
