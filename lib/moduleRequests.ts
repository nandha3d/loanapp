import prisma from '@/lib/db';
import { ALL_MODULES, normalizeModuleList, type ModuleKey } from '@/types/modules';

type Requester = { tenantId: string; userId: string };

// Subscription requests belong to the requester across the tenant's modules and branches.
export async function moduleRequestHistory({ tenantId, userId }: Requester) {
  const [subscription, history] = await Promise.all([
    prisma.tenantSubscription.findUnique({ where: { tenantId }, select: { enabledModules: true } }),
    prisma.moduleRequest.findMany({
      where: { tenantId, requestedById: userId },
      select: { id: true, appType: true, reason: true, status: true, createdAt: true, reviewedAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
  ]);
  const enabled = normalizeModuleList(subscription?.enabledModules);
  const available = ALL_MODULES.filter(key => !enabled.includes(key) &&
    !history.some(row => row.appType === key && row.status === 'pending'));
  return { available, history };
}

export async function requestModule({ tenantId, userId }: Requester, appType: ModuleKey, reason: string | null) {
  const result = await prisma.$transaction(async tx => {
    // Serialize web and mobile submissions for the same requester, including first requests.
    const locked = await tx.$queryRaw<Array<{id: string}>>`SELECT id FROM users
      WHERE id = ${userId} AND tenant_id = ${tenantId} AND role = 'superadmin'
      AND status = 'active' AND deleted_at IS NULL FOR UPDATE`;
    if (!locked.length) return { success: false, error: 'Forbidden' } as const;
    const existing = await tx.moduleRequest.findFirst({
      where: { tenantId, requestedById: userId, appType, status: 'pending' },
    });
    if (existing) return { success: false, error: 'A pending request for this module already exists.' } as const;
    const sub = await tx.tenantSubscription.findUnique({ where: { tenantId }, select: { enabledModules: true } });
    if (normalizeModuleList(sub?.enabledModules).includes(appType)) {
      return { success: false, error: 'This module is already enabled in your subscription.' } as const;
    }
    await tx.moduleRequest.create({ data: { tenantId, requestedById: userId, appType, reason, status: 'pending' } });
    return { success: true } as const;
  });
  if (result.success) {
    await prisma.systemNotification.create({
      data: {
        tenantId,
        appType: 'microlending',
        type: 'module_request',
        icon: 'extension',
        title: 'Module request submitted',
        message: `A superadmin requested to enable module: ${appType}.`,
        link: '/admin/module-requests',
      },
    }).catch(() => {});

  }
  return result;
}
