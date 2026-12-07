import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import prisma from '@/lib/db';
import { getNidhiEdition, NIDHI_APP_TYPE, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import { sendEmail } from '@/lib/notify/channels/email';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const RECOVERY_KEY_PREFIX = 'nidhi_recovery:';
const STAFF_ROLES = ['superadmin', 'admin', 'agent'] as const;

type RecoveryKind = 'reset' | 'invite';

type StoredRecoveryRecord = {
  tokenHash: string;
  kind: RecoveryKind;
  expiresAt: string;
  issuedBy: string;
};

function requireAuthSecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET_REQUIRED');
  return secret;
}

function hashRecoveryCode(userId: string, code: string): string {
  const secret = requireAuthSecret();
  return createHmac('sha256', secret)
    .update(`nidhi-recovery:${userId}:${code.trim().toUpperCase()}`)
    .digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export async function issueNidhiRecoveryTokenInTx(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    userId: string;
    kind: RecoveryKind;
    issuedBy: string;
    ttlMinutes?: number;
  },
) {
  const code = randomBytes(6).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 30) * 60_000);
  const record: StoredRecoveryRecord = {
    tokenHash: hashRecoveryCode(input.userId, code),
    kind: input.kind,
    expiresAt: expiresAt.toISOString(),
    issuedBy: input.issuedBy,
  };

  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId: input.tenantId, key: `${RECOVERY_KEY_PREFIX}${input.userId}` } },
    update: { value: JSON.stringify(record), group: 'nidhi_auth' },
    create: {
      tenantId: input.tenantId,
      key: `${RECOVERY_KEY_PREFIX}${input.userId}`,
      value: JSON.stringify(record),
      group: 'nidhi_auth',
    },
  });

  await tx.auditLog.create({
    data: {
      tenantId: input.tenantId,
      userId: input.issuedBy === 'self_service' ? input.userId : input.issuedBy,
      action: input.kind === 'invite' ? 'nidhi_staff_invite_issued' : 'nidhi_password_reset_requested',
      entityType: 'user',
      entityId: input.userId,
      newValue: JSON.stringify({ kind: input.kind, expiresAt: record.expiresAt }),
    },
  });

  return { code, expiresAt: record.expiresAt };
}

export async function requestNidhiPasswordReset(req: Request, identifierRaw: string) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') {
    throw new Error('NIDHI_ROUTE_DISABLED');
  }
  const identifier = identifierRaw.trim();
  if (!identifier) throw new Error('NIDHI_IDENTIFIER_REQUIRED');

  const windowMs = 10 * 60 * 1000;
  const ip = getClientIp(req);
  const [idLimit, ipLimit] = await Promise.all([
    checkRateLimit(`nidhi:fpw:id:${identifier.toLowerCase()}`, { limit: 5, windowMs }),
    checkRateLimit(`nidhi:fpw:ip:${ip}`, { limit: 20, windowMs }),
  ]);
  if (!idLimit.allowed || !ipLimit.allowed) {
    return { sent: true as const };
  }

  const user = await prisma.user.findFirst({
    where: {
      tenantId: edition.tenantId,
      appType: NIDHI_APP_TYPE,
      role: { in: [...STAFF_ROLES] },
      status: 'active',
      deletedAt: null,
      OR: [
        { username: identifier },
        { email: identifier.toLowerCase() },
      ],
    },
    select: { id: true, name: true, email: true, username: true },
  });

  if (!user) {
    return { sent: true as const };
  }

  const issued = await prisma.$transaction((tx) =>
    issueNidhiRecoveryTokenInTx(tx, {
      tenantId: edition.tenantId,
      userId: user.id,
      kind: 'reset',
      issuedBy: 'self_service',
      ttlMinutes: 15,
    }),
  );

  if (user.email) {
    await sendEmail(
      edition.tenantId,
      user.email,
      `${NIDHI_PRODUCT_NAME} recovery code`,
      `<p>Hello ${user.name},</p><p>Your single-use recovery code for ${user.username} is <strong>${issued.code}</strong>.</p><p>This code expires in 15 minutes.</p>`,
      { event: 'nidhi_password_reset' },
      { system: true },
    ).catch(() => null);
  }

  if (process.env.NIDHI_SANDBOX_RETURN_RECOVERY_CODE === '1') {
    return { sent: true as const, sandboxCode: issued.code };
  }
  return { sent: true as const };
}

export async function completeNidhiPasswordReset(
  req: Request,
  input: { identifier: string; code: string; newPassword: string },
) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') {
    throw new Error('NIDHI_ROUTE_DISABLED');
  }
  const identifier = input.identifier.trim();
  const code = input.code.trim().toUpperCase();
  if (!identifier || !code || input.newPassword.length < 8) {
    throw new Error('NIDHI_RESET_INPUT_INVALID');
  }

  const windowMs = 10 * 60 * 1000;
  const ip = getClientIp(req);
  const [idLimit, ipLimit] = await Promise.all([
    checkRateLimit(`nidhi:rpw:id:${identifier.toLowerCase()}`, { limit: 5, windowMs }),
    checkRateLimit(`nidhi:rpw:ip:${ip}`, { limit: 15, windowMs }),
  ]);
  if (!idLimit.allowed || !ipLimit.allowed) {
    throw new Error('NIDHI_RATE_LIMITED');
  }

  const user = await prisma.user.findFirst({
    where: {
      tenantId: edition.tenantId,
      appType: NIDHI_APP_TYPE,
      role: { in: [...STAFF_ROLES] },
      status: 'active',
      deletedAt: null,
      OR: [
        { username: identifier },
        { email: identifier.toLowerCase() },
      ],
    },
    select: { id: true, username: true },
  });
  if (!user) throw new Error('NIDHI_RECOVERY_CODE_INVALID');

  const key = `${RECOVERY_KEY_PREFIX}${user.id}`;
  const setting = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: edition.tenantId, key } },
    select: { id: true, value: true },
  });
  if (!setting) throw new Error('NIDHI_RECOVERY_CODE_INVALID');

  let parsed: StoredRecoveryRecord | null = null;
  try {
    parsed = JSON.parse(setting.value) as StoredRecoveryRecord;
  } catch {
    parsed = null;
  }
  if (!parsed || !parsed.tokenHash || !parsed.expiresAt || new Date(parsed.expiresAt) <= new Date()) {
    throw new Error('NIDHI_RECOVERY_CODE_EXPIRED');
  }

  const submittedHash = hashRecoveryCode(user.id, code);
  if (!constantTimeHexEqual(submittedHash, parsed.tokenHash)) {
    throw new Error('NIDHI_RECOVERY_CODE_INVALID');
  }

  const passwordHash = await hash(input.newPassword, 12);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });
    await tx.appSetting.deleteMany({
      where: { tenantId: edition.tenantId, key },
    });
    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: user.id,
        action: parsed.kind === 'invite' ? 'nidhi_staff_invite_accepted' : 'nidhi_password_reset_completed',
        entityType: 'user',
        entityId: user.id,
        newValue: JSON.stringify({ username: user.username, kind: parsed.kind }),
      },
    });
  });

  return { reset: true as const, username: user.username };
}
