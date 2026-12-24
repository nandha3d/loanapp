import prisma from '@/lib/db';
import { normalizeModuleList, type ModuleKey } from '@/types/modules';

// JWT callers have no web branch cookie. Check the resolved v1 scope directly.
export async function canUseModule(ctx: { tenantId: string; appType: string; branchId: string | null }, module: ModuleKey) {
  if (ctx.appType !== module) return false;
  const { tenantId, branchId } = ctx;
  const subscription = await prisma.tenantSubscription.findUnique({
    where: { tenantId }, select: { enabledModules: true },
  });
  if (!normalizeModuleList(subscription?.enabledModules).includes(module)) return false;
  if (!branchId) return true;
  const branch = await prisma.branch.findFirst({
    where: { tenantId, id: branchId, status: 'active', deletedAt: null }, select: { enabledModules: true },
  });
  return normalizeModuleList(branch?.enabledModules).includes(module);
}
