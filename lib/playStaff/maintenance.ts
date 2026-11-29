import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PLAY_SESSION_RETENTION_DAYS = 7;

export function resolvePlaySessionRetentionDays(raw = process.env.PLAY_SESSION_RETENTION_DAYS): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 365) {
    return DEFAULT_PLAY_SESSION_RETENTION_DAYS;
  }
  return parsed;
}

/**
 * Purges expired or revoked Play staff session rows past the retention window.
 */
export async function purgeExpiredPlayStaffSessions(input: {
  now?: Date;
  retentionDays?: number;
} = {}) {
  const now = input.now ?? new Date();
  const retentionDays = input.retentionDays ?? resolvePlaySessionRetentionDays();
  const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);

  const { count } = await prisma.playStaffSession.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: cutoff } },
        { revokedAt: { lt: cutoff } },
      ],
    },
  });

  return {
    deleted: count,
    retentionDays,
    cutoff: cutoff.toISOString(),
  };
}

/**
 * Revokes all active Play staff sessions, mobile refresh tokens, and device
 * push tokens for a user inside an active database transaction.
 */
export async function revokeAllSessionsForUser(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; userId: string; now?: Date },
) {
  const now = input.now ?? new Date();
  const [playSessions, mobileTokens, deviceTokens] = await Promise.all([
    tx.playStaffSession.updateMany({
      where: { tenantId: input.tenantId, userId: input.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    tx.mobileRefreshToken.updateMany({
      where: { tenantId: input.tenantId, userId: input.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    tx.deviceToken.deleteMany({
      where: { userId: input.userId },
    }),
  ]);

  await tx.user.updateMany({
    where: { id: input.userId, tenantId: input.tenantId },
    data: { updatedAt: now },
  });

  return {
    playSessionsRevoked: playSessions.count,
    mobileTokensRevoked: mobileTokens.count,
    deviceTokensCleared: deviceTokens.count,
  };
}

/**
 * Revokes all active Play, legacy mobile, and web sessions for staff accounts
 * matching a completed deletion request.
 */
export async function revokeStaffSessionsForDeletionRequest(input: {
  email: string;
  organization?: string | null;
  actorUserId: string;
  reference: string;
  now?: Date;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) {
    return { usersMatched: 0, playSessionsRevoked: 0, mobileTokensRevoked: 0, deviceTokensCleared: 0 };
  }

  const now = input.now ?? new Date();
  const candidates = await prisma.user.findMany({
    where: {
      email: normalizedEmail,
      deletedAt: null,
      role: { not: 'developer' },
    },
    select: {
      id: true,
      tenantId: true,
      tenant: { select: { name: true, slug: true } },
    },
  });

  const orgFilter = input.organization?.trim().toLowerCase();
  const filtered = orgFilter
    ? candidates.filter((c) => {
        const slug = c.tenant.slug.toLowerCase();
        const name = c.tenant.name.toLowerCase();
        return slug === orgFilter || name === orgFilter;
      })
    : candidates;
  const targets = filtered.length > 0 ? filtered : candidates;

  if (targets.length === 0) {
    return { usersMatched: 0, playSessionsRevoked: 0, mobileTokensRevoked: 0, deviceTokensCleared: 0 };
  }

  return prisma.$transaction(async (tx) => {
    let playSessionsRevoked = 0;
    let mobileTokensRevoked = 0;
    let deviceTokensCleared = 0;

    for (const user of targets) {
      const revoked = await revokeAllSessionsForUser(tx, {
        tenantId: user.tenantId,
        userId: user.id,
        now,
      });
      await tx.user.updateMany({
        where: { id: user.id, tenantId: user.tenantId },
        data: { status: 'suspended', updatedAt: now },
      });
      await tx.auditLog.create({
        data: {
          tenantId: user.tenantId,
          userId: input.actorUserId,
          action: 'deletion_revoke_sessions',
          entityType: 'user',
          entityId: user.id,
          newValue: JSON.stringify({
            reference: input.reference,
            ...revoked,
          }),
        },
      });
      playSessionsRevoked += revoked.playSessionsRevoked;
      mobileTokensRevoked += revoked.mobileTokensRevoked;
      deviceTokensCleared += revoked.deviceTokensCleared;
    }

    return {
      usersMatched: targets.length,
      playSessionsRevoked,
      mobileTokensRevoked,
      deviceTokensCleared,
    };
  });
}
