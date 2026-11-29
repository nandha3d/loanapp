import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { authorizeCron } from '@/lib/cronAuth';
import { apiError } from '@/lib/utils';
import { purgeExpiredPlayStaffSessions } from '@/lib/playStaff/maintenance';

/**
 * GET /api/cron/play-session-purge
 *
 * Purges expired or revoked Play staff session rows past the retention window
 * (`PLAY_SESSION_RETENTION_DAYS`, default 7 days). Secured with CRON_SECRET.
 */
export async function GET(request: Request) {
  const denied = authorizeCron(request);
  if (denied) return denied;

  const lockId = 'play_session_purge';
  const now = new Date();
  const existing = await prisma.cronLock.findUnique({ where: { id: lockId } });
  if (existing && existing.expiresAt > now) {
    return apiError('play-session-purge already running', 429);
  }
  await prisma.cronLock.upsert({
    where: { id: lockId },
    create: { id: lockId, lockedAt: now, expiresAt: new Date(now.getTime() + 15 * 60_000) },
    update: { lockedAt: now, expiresAt: new Date(now.getTime() + 15 * 60_000) },
  });

  try {
    const result = await purgeExpiredPlayStaffSessions({ now });
    return NextResponse.json({
      success: true,
      runDate: now.toISOString(),
      ...result,
    });
  } catch (e) {
    return apiError(e instanceof Error ? e.message : 'play-session-purge failed', 500);
  } finally {
    await prisma.cronLock.delete({ where: { id: lockId } }).catch(() => {});
  }
}
