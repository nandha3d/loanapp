import { createHash } from 'node:crypto';
import prisma from '@/lib/db';
import { getSetting } from '@/lib/tenant';
import { dutyWindow } from './duty';

export async function loadDutyWindow(tenantId: string) {
  const [start, end, zone] = await Promise.all([
    getSetting(tenantId, 'gps_duty_start', '00:00'),
    getSetting(tenantId, 'gps_duty_end', '23:59'),
    getSetting(tenantId, 'timezone', 'Asia/Kolkata'),
  ]);
  return dutyWindow(start, end, zone);
}

type Agent = { tenantId: string; userId: string; appType: string; branchId: string | null; role: string };

export async function trackingPolicy(ctx: Agent) {
  if (ctx.role !== 'agent' || !ctx.tenantId || !ctx.userId || !ctx.appType || ctx.appType === 'chitfunds') return null;
  const { tenantId, appType, branchId, userId } = ctx;
  const agent = await prisma.user.findFirst({
    where: {
      id: userId, tenantId, branchId, appType, role: 'agent', status: 'active', deletedAt: null,
      tenant: { status: 'active', subscription: { gpsTrackingEnabled: true } },
    },
    select: { id: true },
  });
  if (!agent) return null;
  const owner = createHash('sha256').update(JSON.stringify([tenantId, userId, appType, branchId])).digest('hex');
  return { owner, onDuty: await loadDutyWindow(tenantId) };
}

// Zero preserves legacy playback until the operator configures a maximum gap.
export async function trailGapMs(tenantId: string) {
  const minutes = Number(await getSetting(tenantId, 'gps_trail_gap_minutes', '0'));
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0;
}
