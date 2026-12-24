import prisma from '@/lib/db';
import { routeWhere, type RouteActor } from '@/lib/routes/service';

export class RouteSplitError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface RouteSplitInput {
  sourceRouteId: string;
  targetRouteId?: string | null;
  newTargetRouteName?: string | null;
  assignedAgentId?: string | null;
  customerIds: string[];
  reason?: string | null;
}

export interface RouteSplitPreview {
  sourceRoute: { id: string; name: string; branchId: string | null };
  targetRoute: { id: string | null; name: string; isNew: boolean };
  customerCount: number;
  activeLoanCount: number;
  totalOutstandingPrincipal: number;
  customerIds: string[];
}

function assertManager(actor: RouteActor) {
  if (!['admin', 'superadmin', 'developer'].includes(actor.role)) {
    throw new RouteSplitError('Forbidden: manager role required', 403);
  }
}

export function validateRouteSplitInput(input: RouteSplitInput): string[] {
  const uniqueIds = Array.from(new Set((input.customerIds || []).filter((id) => typeof id === 'string' && id.trim())));
  if (!input.sourceRouteId?.trim()) throw new RouteSplitError('sourceRouteId is required', 400);
  if (!input.targetRouteId?.trim() && !input.newTargetRouteName?.trim()) {
    throw new RouteSplitError('Select an existing destination route or enter a new route name', 400);
  }
  if (input.targetRouteId && input.targetRouteId === input.sourceRouteId) {
    throw new RouteSplitError('Destination route must differ from source route', 400);
  }
  if (uniqueIds.length === 0) {
    throw new RouteSplitError('Select at least one customer to transfer', 400);
  }
  return uniqueIds;
}

/**
 * Pure read-only impact preview for splitting a collection line (ILP-REQ-015).
 * Strictly enforces tenant, appType, and active branch boundaries (SCOPE-3/SCOPE-14).
 */
export async function previewRouteSplit(
  actor: RouteActor,
  input: RouteSplitInput,
): Promise<RouteSplitPreview> {
  assertManager(actor);
  const customerIds = validateRouteSplitInput(input);

  const source = await prisma.route.findFirst({
    where: routeWhere(actor, input.sourceRouteId),
    select: { id: true, name: true, branchId: true },
  });
  if (!source) throw new RouteSplitError('Source route not found', 404);

  let targetName = (input.newTargetRouteName || '').trim();
  let targetId: string | null = null;
  let isNew = true;

  if (input.targetRouteId) {
    const target = await prisma.route.findFirst({
      where: routeWhere(actor, input.targetRouteId),
      select: { id: true, name: true, branchId: true },
    });
    if (!target) throw new RouteSplitError('Destination route not found', 404);
    if (source.branchId !== target.branchId) {
      throw new RouteSplitError('Cross-branch route transfer requires separate branch-merge approval (SCOPE-14)', 403);
    }
    targetId = target.id;
    targetName = target.name;
    isNew = false;
  }

  const customers = await prisma.customer.findMany({
    where: {
      id: { in: customerIds },
      tenantId: actor.tenantId,
      appType: actor.appType,
      routeId: source.id,
      ...(source.branchId ? { branchId: source.branchId } : {}),
    },
    select: {
      id: true,
      loans: {
        where: { status: { in: ['active', 'overdue'] } },
        select: { id: true, principal: true },
      },
    },
  });

  if (customers.length !== customerIds.length) {
    throw new RouteSplitError('One or more selected customers are not on the source route', 400);
  }

  let activeLoanCount = 0;
  let totalOutstandingPrincipal = 0;
  for (const c of customers) {
    activeLoanCount += c.loans.length;
    for (const l of c.loans) totalOutstandingPrincipal += Number(l.principal || 0);
  }

  return {
    sourceRoute: source,
    targetRoute: { id: targetId, name: targetName, isNew },
    customerCount: customers.length,
    activeLoanCount,
    totalOutstandingPrincipal: Math.round(totalOutstandingPrincipal * 100) / 100,
    customerIds: customers.map((c) => c.id),
  };
}

/**
 * Atomic line-splitting transaction (ILP-REQ-015, SCOPE-14, SEC-2).
 * Updates Customer.routeId and RouteStop rows ONLY — historical CollectionEntry
 * and CollectionRun records retain their original route/agent attribution.
 */
export async function executeRouteSplit(
  actor: RouteActor,
  input: RouteSplitInput,
): Promise<{ targetRouteId: string; targetRouteName: string; movedCount: number }> {
  const preview = await previewRouteSplit(actor, input);

  return prisma.$transaction(async (tx) => {
    let targetRouteId = preview.targetRoute.id;
    const targetRouteName = preview.targetRoute.name;

    if (!targetRouteId) {
      if (input.assignedAgentId) {
        const agent = await tx.user.findFirst({
          where: {
            id: input.assignedAgentId,
            tenantId: actor.tenantId,
            appType: actor.appType,
            role: 'agent',
            status: 'active',
            ...(preview.sourceRoute.branchId ? { branchId: preview.sourceRoute.branchId } : {}),
          },
          select: { id: true },
        });
        if (!agent) throw new RouteSplitError('Assigned agent not found in source branch/module', 400);
      }

      const created = await tx.route.create({
        data: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: preview.sourceRoute.branchId,
          name: targetRouteName,
          assignedAgentId: input.assignedAgentId || null,
        },
        select: { id: true },
      });
      targetRouteId = created.id;
      if (input.assignedAgentId) {
        await tx.routeAgent.upsert({
          where: { routeId_agentId: { routeId: targetRouteId, agentId: input.assignedAgentId } },
          create: { routeId: targetRouteId, agentId: input.assignedAgentId },
          update: {},
        });
      }
    }

    const updated = await tx.customer.updateMany({
      where: {
        id: { in: preview.customerIds },
        tenantId: actor.tenantId,
        appType: actor.appType,
        routeId: preview.sourceRoute.id,
      },
      data: { routeId: targetRouteId },
    });

    // Preserve stop sequence ordering on the new route cleanly.
    const existingMax = await tx.routeStop.aggregate({
      where: { tenantId: actor.tenantId, routeId: targetRouteId },
      _max: { sequence: true },
    });
    let nextSeq = (existingMax._max.sequence ?? 0) + 1;
    await tx.routeStop.deleteMany({
      where: {
        tenantId: actor.tenantId,
        routeId: preview.sourceRoute.id,
        customerId: { in: preview.customerIds },
      },
    });
    for (const customerId of preview.customerIds) {
      await tx.routeStop.create({
        data: {
          tenantId: actor.tenantId,
          routeId: targetRouteId,
          customerId,
          sequence: nextSeq++,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'route_split_transfer',
        entityType: 'route',
        entityId: targetRouteId,
        oldValue: JSON.stringify({
          sourceRouteId: preview.sourceRoute.id,
          sourceRouteName: preview.sourceRoute.name,
        }),
        newValue: JSON.stringify({
          targetRouteId,
          targetRouteName,
          movedCount: updated.count,
          customerIds: preview.customerIds,
          reason: input.reason || null,
        }),
      },
    });

    return {
      targetRouteId,
      targetRouteName,
      movedCount: updated.count,
    };
  });
}
