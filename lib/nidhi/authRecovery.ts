import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import prisma from '@/lib/db';
import { escapeHtml } from '@/lib/escapeHtml';
import {
  getNidhiCustomerProfile,
  getNidhiEdition,
  getNidhiHostedProfile,
  isNidhiSandboxRuntimeAllowed,
  NIDHI_APP_TYPE,
  NIDHI_PRODUCT_NAME,
} from '@/lib/nidhi/edition';
import { recordNidhiDemoEgressSuppressed } from '@/lib/nidhi/demoEgressSink';
import { sendEmail } from '@/lib/notify/channels/email';
import { revokeAllSessionsForUser } from '@/lib/playStaff/maintenance';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { openSetup, sealSetup } from '@/lib/twoFactorToken';
import { isNidhiDemoAccessExpiredInTx } from './authority';
import { requiresHostedNidhiStaffMfaInTx } from './staffMfa';

const RECOVERY_KEY_PREFIX = 'nidhi_recovery:';
const SESSION_REVOKED_KEY_PREFIX = 'nidhi_session_revoked_at:';
const STAFF_ROLES = ['superadmin', 'admin', 'agent'] as const;

type RecoveryKind = 'reset' | 'invite';

type StoredRecoveryRecord = {
  tokenHash: string;
  kind: RecoveryKind;
  expiresAt: string;
  issuedBy: string | null;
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
    issuedBy: string | null;
    ttlMinutes?: number;
  },
) {
  const safeTtlMinutes = Math.min(Math.max(1, Math.trunc(input.ttlMinutes ?? 30)), 7 * 24 * 60);
  const code = randomBytes(6).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + safeTtlMinutes * 60_000);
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
  if (!edition || !isNidhiSandboxRuntimeAllowed()) {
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
    if (getNidhiHostedProfile()) {
      await recordNidhiDemoEgressSuppressed({
        tenantId: edition.tenantId,
        channel: 'email_recovery',
        event: 'nidhi_password_reset',
        entityType: 'user',
        entityId: user.id,
      });
    } else {
      await sendEmail(
        edition.tenantId,
        user.email,
        `${NIDHI_PRODUCT_NAME} recovery code`,
        `<p>Hello ${escapeHtml(user.name)},</p><p>Your single-use recovery code for ${escapeHtml(user.username)} is <strong>${issued.code}</strong>.</p><p>This code expires in 15 minutes.</p>`,
        { event: 'nidhi_password_reset', entityType: 'user', entityId: user.id, appType: NIDHI_APP_TYPE },
        { system: true, privateMessage: true },
      ).catch(() => null);
    }
  }

  if (
    !getNidhiCustomerProfile() &&
    process.env.NIDHI_SANDBOX_RETURN_RECOVERY_CODE === '1' &&
    (process.env.NODE_ENV === 'test' || process.env.NIDHI_ISOLATED_TEST_MODE === '1')
  ) {
    return { sent: true as const, sandboxCode: issued.code };
  }
  return { sent: true as const };
}

export async function completeNidhiPasswordReset(
  req: Request,
  input: { identifier: string; code: string; newPassword: string; authenticator?: { setupToken: string; code: string } },
) {
  const edition = getNidhiEdition();
  const hosted = getNidhiHostedProfile();
  if (!edition || !isNidhiSandboxRuntimeAllowed()) {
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

  const staffScope = {
    tenantId: edition.tenantId,
    appType: NIDHI_APP_TYPE,
    role: { in: [...STAFF_ROLES] },
    status: 'active',
    deletedAt: null,
    tenant: { status: 'active', deletedAt: null },
  };
  const staff = await prisma.user.findFirst({
    where: { ...staffScope, OR: [{ username: identifier }, { email: identifier.toLowerCase() }] },
    select: { id: true },
  });
  if (!staff) throw new Error('NIDHI_RECOVERY_CODE_INVALID');

  const key = `${RECOVERY_KEY_PREFIX}${staff.id}`;
  const submittedHash = hashRecoveryCode(staff.id, code);
  const passwordHash = await hash(input.newPassword, 12);

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; value: string }>>`
        SELECT id, value
        FROM app_settings
        WHERE tenant_id = ${edition.tenantId} AND \`key\` = ${key}
        FOR UPDATE
      `;
      const setting = rows[0];
      if (!setting) throw new Error('NIDHI_RECOVERY_CODE_INVALID');

      let parsed: StoredRecoveryRecord | null = null;
      try {
        parsed = JSON.parse(setting.value) as StoredRecoveryRecord;
      } catch {
        parsed = null;
      }
      const now = new Date();
      const expiresAt = Date.parse(parsed?.expiresAt ?? '');
      if (!parsed?.tokenHash || !Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
        throw new Error('NIDHI_RECOVERY_CODE_EXPIRED');
      }
      if (hosted && parsed.kind !== 'invite') throw new Error('NIDHI_RECOVERY_CODE_INVALID');
      if (!constantTimeHexEqual(submittedHash, parsed.tokenHash)) {
        throw new Error('NIDHI_RECOVERY_CODE_INVALID');
      }

      const user = await tx.user.findFirst({
        where: { ...staffScope, id: staff.id },
        select: { id: true, tenantId: true, username: true, role: true, totpSecret: true },
      });
      if (!user || (hosted && await isNidhiDemoAccessExpiredInTx(tx, edition.tenantId, user.id, now))) {
        throw new Error('NIDHI_RECOVERY_CODE_INVALID');
      }

      let authenticatorSecret: string | undefined;
      if (hosted && !user.totpSecret && await requiresHostedNidhiStaffMfaInTx(tx, user, now)) {
        const setupClaims = {
          tenantId: edition.tenantId,
          userId: user.id,
          version: parsed.tokenHash,
          purpose: 'nidhi-hosted-invite' as const,
        };
        if (!input.authenticator) {
          const secret = generateSecret();
          return {
            authenticatorSetup: {
              secret,
              qrCodeUrl: await QRCode.toDataURL(generateURI({ secret, label: user.username, issuer: NIDHI_PRODUCT_NAME })),
              setupToken: await sealSetup({ ...setupClaims, secret }),
            },
          };
        }
        try {
          authenticatorSecret = await openSetup(input.authenticator.setupToken, setupClaims);
          if (!verifySync({ token: input.authenticator.code, secret: authenticatorSecret }).valid) {
            throw new Error('Invalid authenticator code');
          }
        } catch {
          throw new Error('NIDHI_AUTHENTICATOR_SETUP_FAILED');
        }
      } else if (input.authenticator) {
        throw new Error('NIDHI_AUTHENTICATOR_SETUP_FAILED');
      }

      const consumed = await tx.appSetting.deleteMany({
        where: { id: setting.id, tenantId: edition.tenantId, key, value: setting.value },
      });
      if (consumed.count !== 1) {
        throw new Error('NIDHI_RECOVERY_CODE_ALREADY_USED');
      }

      const updatedUser = await tx.user.updateMany({
        where: { ...staffScope, id: user.id, role: user.role, totpSecret: user.totpSecret },
        data: { passwordHash, ...(authenticatorSecret ? { totpSecret: authenticatorSecret } : {}) },
      });
      if (updatedUser.count !== 1) throw new Error('NIDHI_RECOVERY_CODE_INVALID');

      await revokeAllSessionsForUser(tx, {
        tenantId: edition.tenantId,
        userId: user.id,
        now,
      });

      const revokedKey = `${SESSION_REVOKED_KEY_PREFIX}${user.id}`;
      await tx.appSetting.upsert({
        where: { tenantId_key: { tenantId: edition.tenantId, key: revokedKey } },
        update: { value: String(now.getTime()), group: 'nidhi_auth' },
        create: {
          tenantId: edition.tenantId,
          key: revokedKey,
          value: String(now.getTime()),
          group: 'nidhi_auth',
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId: edition.tenantId,
          userId: user.id,
          action: parsed.kind === 'invite' ? 'nidhi_staff_invite_accepted' : 'nidhi_password_reset_completed',
          entityType: 'user',
          entityId: user.id,
          newValue: JSON.stringify({
            username: user.username,
            kind: parsed.kind,
            ...(authenticatorSecret ? { authenticatorEnrolled: true } : {}),
            sessionsRevokedAt: now.toISOString(),
          }),
        },
      });
      return { reset: true as const, username: user.username };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
