import { NextRequest } from 'next/server';
import { isGpsTrackingEnabled } from '@/lib/gps/locationVerifier';
import { loadDutyWindow, trailGapMs } from '@/lib/gps/policy';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { distanceMeters } from '@/lib/gps/geofence';
import { gpsAgentWhere } from '@/lib/gps/routeProgress';

/**
 * GET /api/v1/gps/idle-check
 * Evaluates active agent location pings over the configured idle period.
 * If displacement is less than 10m, triggers a stationary system notification.
 * Admin only.
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);

  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) {
    return fail('Forbidden', 403);
  }

  try {
    const { getSetting } = await import('@/lib/tenant');
    if (!await isGpsTrackingEnabled(ctx.tenantId)) return fail('Forbidden', 403);
    if (!(await loadDutyWindow(ctx.tenantId))(new Date())) return ok({ flagged: [] });
    const raw = await getSetting(ctx.tenantId, 'gps_idle_minutes', '30');
    const idleMinutes = Number.isSafeInteger(Number(raw)) && Number(raw) > 0 ? Number(raw) : 30;
    const interval = idleMinutes * 60_000;
    const maxGap = Math.min(interval, await trailGapMs(ctx.tenantId) || interval);
    const now = new Date();
    const idleCutoff = new Date(now.getTime() - interval);

    const agents = await prisma.user.findMany({
      // Caller's module + active branch, like the rest of GPS (SCOPE-12).
      where: gpsAgentWhere(ctx),
      select: { id: true, name: true, branchId: true },
    });

    const flagged: Array<{
      agentId: string;
      agentName: string;
      displacement: number;
      pingCount: number;
      lastSeen: Date;
    }> = [];

    for (const agent of agents) {
      const scope = { tenantId: ctx.tenantId, branchId: agent.branchId, agentId: agent.id, isOnDuty: true };
      // Include the observation immediately before the cutoff to prove elapsed time.
      const anchor = await prisma.agentLocationPing.findFirst({
        where: { ...scope, capturedAt: { lte: idleCutoff, gte: new Date(idleCutoff.getTime() - maxGap) } },
        orderBy: { capturedAt: 'desc' },
      });
      if (!anchor) continue;
      const pings = await prisma.agentLocationPing.findMany({
        where: { ...scope, capturedAt: { gte: anchor.capturedAt, lte: now } },
        orderBy: { capturedAt: 'asc' },
      });
      if (pings.length < 2) continue;
      const last = pings[pings.length - 1].capturedAt.getTime();
      if (last - anchor.capturedAt.getTime() < interval || now.getTime() - last > maxGap) continue;
      if (pings.some((point, i) => i && point.capturedAt.getTime() - pings[i - 1].capturedAt.getTime() > maxGap)) continue;

      let maxDist = 0;
      for (let i = 0; i < pings.length; i++) {
        for (let j = i + 1; j < pings.length; j++) {
          const dist = distanceMeters(
            pings[i].lat,
            pings[i].lng,
            pings[j].lat,
            pings[j].lng,
          );
          if (dist > maxDist) maxDist = dist;
        }
      }

      // If max displacement is less than 10 meters, agent is flagged as idle
      if (maxDist < 10) {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const dedupeKey = `agent_stationary:${agent.id}`;
        await prisma.$transaction(async tx => {
          const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users
            WHERE id = ${agent.id} AND tenant_id = ${ctx.tenantId} AND app_type = ${ctx.appType}
            AND branch_id <=> ${agent.branchId} AND role = 'agent' AND status = 'active'
            AND deleted_at IS NULL FOR UPDATE`;
          if (!locked.length) return;
          const target = {
            tenantId: ctx.tenantId, appType: ctx.appType, branchId: agent.branchId,
            type: 'agent_stationary', dedupeKey,
          };
          const existing = await tx.systemNotification.findFirst({
            where: { ...target, createdAt: { gte: oneHourAgo } },
          });
          if (existing) return;
          await tx.systemNotification.create({
            data: {
              ...target,
              icon: 'person_pin',
              title: 'Agent Stationary Alert',
              message: `Agent ${agent.name} has been stationary (movement < 10m) for over ${idleMinutes} minutes.`,
              link: '/route-tracker',
              targetRole: 'admin',
            },
          });
        });

        flagged.push({
          agentId: agent.id,
          agentName: agent.name,
          displacement: maxDist,
          pingCount: pings.length,
          lastSeen: pings[pings.length - 1].capturedAt,
        });
      }
    }

    return ok({ flagged });
  } catch (e: any) {
    console.error('[/api/v1/gps/idle-check GET]', e);
    return fail(e?.message ?? 'Failed to perform stationary agent check', 500);
  }
}
