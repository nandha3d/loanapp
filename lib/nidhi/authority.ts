import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import {
  getNidhiEdition,
  getNidhiHostedProfile,
  isNidhiSandboxRuntimeAllowed,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
} from '@/lib/nidhi/edition';

export type NidhiFinancialAuthorityRole = 'maker' | 'checker' | 'teller';

export type NidhiAuthorityGrant = {
  id: string;
  userId: string;
  role: NidhiFinancialAuthorityRole;
  branchId: string; // specific branchId or '*'
  grantedById: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedById: string | null;
  reason: string;
  isDelegation: boolean;
};

const AUTHORITY_GRANTS_KEY = 'nidhi_authority_grants';
const DEMO_VIEWER_USERS_KEY = 'nidhi_demo_viewer_users';
export const NIDHI_DEMO_ACCESS_EXPIRY_PREFIX = 'nidhi_demo_access_expiry:';
type DbClient = Prisma.TransactionClient | typeof prisma;

export type NidhiDemoViewerEntry = {
  userId: string;
  expiresAt: string | null;
  grantedAt: string;
  grantedBy: string;
};

function parseDemoViewerEntries(raw: string | null | undefined): NidhiDemoViewerEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NidhiDemoViewerEntry[]) : [];
  } catch {
    return [];
  }
}

export async function isNidhiDemoViewerInTx(
  db: DbClient,
  tenantId: string,
  userId: string,
  now = new Date(),
): Promise<boolean> {
  if (!userId) return false;
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: DEMO_VIEWER_USERS_KEY } },
    select: { value: true },
  });
  const entries = parseDemoViewerEntries(row?.value);
  return entries.some(
    (entry) =>
      entry.userId === userId && (!entry.expiresAt || new Date(entry.expiresAt) > now),
  );
}

export async function setNidhiDemoViewerInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
  input: { enabled: boolean; expiresAt?: string | null; actorId: string },
) {
  const row = await tx.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: DEMO_VIEWER_USERS_KEY } },
    select: { value: true },
  });
  const existing = parseDemoViewerEntries(row?.value).filter((entry) => entry.userId !== userId);
  const next = input.enabled
    ? [
        ...existing,
        {
          userId,
          expiresAt: input.expiresAt ?? null,
          grantedAt: new Date().toISOString(),
          grantedBy: input.actorId,
        },
      ]
    : existing;

  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: DEMO_VIEWER_USERS_KEY } },
    update: { value: JSON.stringify(next), group: 'nidhi_authority' },
    create: {
      tenantId,
      key: DEMO_VIEWER_USERS_KEY,
      value: JSON.stringify(next),
      group: 'nidhi_authority',
    },
  });
}

export async function isNidhiDemoAccessExpiredInTx(
  db: DbClient,
  tenantId: string,
  userId: string,
  now = new Date(),
): Promise<boolean> {
  if (!userId) return false;
  const setting = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: `${NIDHI_DEMO_ACCESS_EXPIRY_PREFIX}${userId}` } },
    select: { value: true },
  });
  if (!setting?.value) return Boolean(getNidhiHostedProfile());
  const parsed = new Date(setting.value);
  return Number.isNaN(parsed.getTime()) || parsed <= now;
}

export async function setNidhiDemoAccessExpiryInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
  expiresAt: Date | null,
) {
  const key = `${NIDHI_DEMO_ACCESS_EXPIRY_PREFIX}${userId}`;
  if (!expiresAt) {
    await tx.appSetting.deleteMany({ where: { tenantId, key } });
    return;
  }
  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId, key } },
    update: { value: expiresAt.toISOString(), group: 'nidhi_auth' },
    create: { tenantId, key, value: expiresAt.toISOString(), group: 'nidhi_auth' },
  });
}

export function envReviewerRole(userId: string | undefined): 'maker' | 'checker' | null {
  const maker = process.env.NIDHI_POLICY_MAKER_ID;
  const checker = process.env.NIDHI_POLICY_CHECKER_ID;
  if (!maker || !checker || maker === checker) return null;
  if (userId === maker) return 'maker';
  return userId === checker ? 'checker' : null;
}

function parseAuthorityGrants(raw: string | null | undefined): NidhiAuthorityGrant[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NidhiAuthorityGrant[]) : [];
  } catch {
    return [];
  }
}

export function isAuthorityGrantActive(
  grant: NidhiAuthorityGrant,
  branchId: string | null | undefined,
  now = new Date(),
): boolean {
  if (grant.revokedAt) return false;
  if (grant.expiresAt && new Date(grant.expiresAt) <= now) return false;
  if (grant.branchId !== '*' && (!branchId || grant.branchId !== branchId)) return false;
  return true;
}

export async function readAuthorityGrantsInTx(
  db: DbClient,
  tenantId: string,
): Promise<NidhiAuthorityGrant[]> {
  const setting = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: AUTHORITY_GRANTS_KEY } },
    select: { value: true },
  });
  return parseAuthorityGrants(setting?.value);
}

export async function resolveNidhiStaffAuthoritiesInTx(
  db: DbClient,
  input: { tenantId: string; branchId: string | null | undefined; userId: string | undefined },
  now = new Date(),
): Promise<{
  reviewerRole: 'maker' | 'checker' | null;
  isTeller: boolean;
  activeGrants: NidhiAuthorityGrant[];
}> {
  if (!input.userId) {
    return { reviewerRole: null, isTeller: false, activeGrants: [] };
  }
  if (await isNidhiDemoViewerInTx(db, input.tenantId, input.userId, now)) {
    return { reviewerRole: null, isTeller: false, activeGrants: [] };
  }
  const grants = await readAuthorityGrantsInTx(db, input.tenantId);
  const activeGrants = grants.filter(
    (g) => g.userId === input.userId && isAuthorityGrantActive(g, input.branchId, now),
  );

  const envRole = envReviewerRole(input.userId);
  const hasMaker = envRole === 'maker' || activeGrants.some((g) => g.role === 'maker');
  const hasChecker = envRole === 'checker' || activeGrants.some((g) => g.role === 'checker');
  const isTeller = activeGrants.some((g) => g.role === 'teller');

  // Strict separation of duties: a user with both maker and checker fails closed.
  let reviewerRole: 'maker' | 'checker' | null = null;
  if (hasMaker && !hasChecker) reviewerRole = 'maker';
  else if (hasChecker && !hasMaker) reviewerRole = 'checker';

  return { reviewerRole, isTeller, activeGrants };
}

export async function resolveNidhiAuthorityRoleInTx(
  db: DbClient,
  input: { tenantId: string; branchId: string | null | undefined; userId: string | undefined },
  now = new Date(),
): Promise<'maker' | 'checker' | null> {
  const resolved = await resolveNidhiStaffAuthoritiesInTx(db, input, now);
  return resolved.reviewerRole;
}

export async function resolveNidhiAuthorityRole(
  input: { tenantId: string; branchId: string | null | undefined; userId: string | undefined },
  now = new Date(),
): Promise<'maker' | 'checker' | null> {
  return resolveNidhiAuthorityRoleInTx(prisma, input, now);
}

export async function listNidhiAuthorityGrants(actor: {
  tenantId: string;
  appType: string;
  role: string;
  userId: string;
}) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  return readAuthorityGrantsInTx(prisma, edition.tenantId);
}

export async function grantNidhiFinancialAuthority(
  actor: { tenantId: string; appType: string; role: string; userId: string },
  input: {
    targetUserId: string;
    authorityRole: NidhiFinancialAuthorityRole;
    branchId: string;
    reason: string;
    expiresAt?: string;
    isDelegation?: boolean;
  },
) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  if (input.targetUserId === actor.userId) {
    throw new Error('NIDHI_SELF_GRANT_FORBIDDEN');
  }
  const cleanReason = input.reason.trim();
  if (!cleanReason) throw new Error('NIDHI_AUTHORITY_REASON_REQUIRED');

  let expiresIso: string | null = null;
  if (input.expiresAt?.trim()) {
    const parsed = new Date(input.expiresAt.trim());
    if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
      throw new Error('NIDHI_AUTHORITY_EXPIRY_INVALID');
    }
    expiresIso = parsed.toISOString();
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${edition.tenantId} FOR UPDATE`;
    const target = await tx.user.findFirst({
      where: {
        id: input.targetUserId,
        tenantId: edition.tenantId,
        appType: NIDHI_APP_TYPE,
        role: { in: ['superadmin', 'admin', 'agent'] },
        status: 'active',
        deletedAt: null,
      },
      select: { id: true, role: true, branchId: true },
    });
    if (!target) throw new Error('NIDHI_STAFF_NOT_FOUND');

    if (input.authorityRole !== 'teller' && !['superadmin', 'admin'].includes(target.role)) {
      throw new Error('NIDHI_AUTHORITY_STAFF_ROLE_INELIGIBLE');
    }

    if (input.branchId !== '*') {
      const branch = await tx.branch.findFirst({
        where: { id: input.branchId, tenantId: edition.tenantId, status: 'active', deletedAt: null },
        select: { id: true },
      });
      if (!branch) throw new Error('NIDHI_BRANCH_NOT_FOUND');
    }

    const now = new Date();
    const existing = await readAuthorityGrantsInTx(tx, edition.tenantId);
    const activeForTarget = existing.filter(
      (g) =>
        g.userId === target.id &&
        !g.revokedAt &&
        (!g.expiresAt || new Date(g.expiresAt) > now),
    );

    const envRole = envReviewerRole(target.id);
    if (
      (input.authorityRole === 'maker' &&
        (envRole === 'checker' || activeForTarget.some((g) => g.role === 'checker'))) ||
      (input.authorityRole === 'checker' &&
        (envRole === 'maker' || activeForTarget.some((g) => g.role === 'maker')))
    ) {
      throw new Error('NIDHI_AUTHORITY_DUAL_ROLE_CONFLICT');
    }

    const grant: NidhiAuthorityGrant = {
      id: `auth-${randomUUID()}`,
      userId: target.id,
      role: input.authorityRole,
      branchId: input.branchId,
      grantedById: actor.userId,
      grantedAt: now.toISOString(),
      expiresAt: expiresIso,
      revokedAt: null,
      revokedById: null,
      reason: cleanReason,
      isDelegation: Boolean(input.isDelegation || expiresIso),
    };

    const nextGrants = [...existing, grant];
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: edition.tenantId, key: AUTHORITY_GRANTS_KEY } },
      update: { value: JSON.stringify(nextGrants), group: 'nidhi_authority' },
      create: {
        tenantId: edition.tenantId,
        key: AUTHORITY_GRANTS_KEY,
        value: JSON.stringify(nextGrants),
        group: 'nidhi_authority',
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_authority_granted',
        entityType: 'user',
        entityId: target.id,
        newValue: JSON.stringify(grant),
      },
    });

    return grant;
  });
}

export async function revokeNidhiFinancialAuthority(
  actor: { tenantId: string; appType: string; role: string; userId: string },
  input: { grantId: string; reason: string },
) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  const cleanReason = input.reason.trim() || 'revoked_by_superadmin';

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${edition.tenantId} FOR UPDATE`;
    const existing = await readAuthorityGrantsInTx(tx, edition.tenantId);
    const idx = existing.findIndex((g) => g.id === input.grantId);
    if (idx < 0) throw new Error('NIDHI_AUTHORITY_GRANT_NOT_FOUND');
    const current = existing[idx];
    if (current.revokedAt) return current;

    const now = new Date();
    const updated: NidhiAuthorityGrant = {
      ...current,
      revokedAt: now.toISOString(),
      revokedById: actor.userId,
      reason: `${current.reason} | revoked: ${cleanReason}`.slice(0, 255),
    };
    const nextGrants = existing.map((g, i) => (i === idx ? updated : g));

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: edition.tenantId, key: AUTHORITY_GRANTS_KEY } },
      update: { value: JSON.stringify(nextGrants), group: 'nidhi_authority' },
      create: {
        tenantId: edition.tenantId,
        key: AUTHORITY_GRANTS_KEY,
        value: JSON.stringify(nextGrants),
        group: 'nidhi_authority',
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_authority_revoked',
        entityType: 'user',
        entityId: current.userId,
        oldValue: JSON.stringify(current),
        newValue: JSON.stringify(updated),
      },
    });

    return updated;
  });
}
