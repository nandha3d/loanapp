import type { Prisma } from '@prisma/client';

export const STAFF_MFA_POLICY_KEY = 'staff_mfa_policy';
export const STAFF_MFA_POLICY_GROUP = 'security';

export type StaffMfaOverride = 'inherit' | 'required' | 'disabled';
export type StoredStaffMfaOverride = Exclude<StaffMfaOverride, 'inherit'>;

export type StaffMfaPolicy = {
  companyEnabled: boolean;
  staffOverrides: Record<string, StoredStaffMfaOverride>;
  updatedAt: string | null;
  updatedByUserId: string | null;
};

type DbClient = Pick<Prisma.TransactionClient, 'appSetting' | 'auditLog' | 'user'>;
type ReadDbClient = Pick<Prisma.TransactionClient, 'appSetting'>;

export function defaultStaffMfaPolicy(): StaffMfaPolicy {
  return {
    companyEnabled: true,
    staffOverrides: {},
    updatedAt: null,
    updatedByUserId: null,
  };
}

export function parseStaffMfaPolicy(raw: string | null | undefined): StaffMfaPolicy {
  if (!raw) return defaultStaffMfaPolicy();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const companyEnabled = typeof parsed.companyEnabled === 'boolean' ? parsed.companyEnabled : true;
    const rawOverrides =
      parsed.staffOverrides && typeof parsed.staffOverrides === 'object' && !Array.isArray(parsed.staffOverrides)
        ? (parsed.staffOverrides as Record<string, unknown>)
        : {};
    const staffOverrides: Record<string, StoredStaffMfaOverride> = {};
    for (const [userId, value] of Object.entries(rawOverrides)) {
      if (userId && (value === 'required' || value === 'disabled')) {
        staffOverrides[userId] = value;
      }
    }
    return {
      companyEnabled,
      staffOverrides,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      updatedByUserId: typeof parsed.updatedByUserId === 'string' ? parsed.updatedByUserId : null,
    };
  } catch {
    return defaultStaffMfaPolicy();
  }
}

export function getStaffMfaOverride(policy: StaffMfaPolicy, userId: string): StaffMfaOverride {
  return policy.staffOverrides[userId] ?? 'inherit';
}

/**
 * Resolves whether authentication code (TOTP / 2FA) is required for a staff user.
 * Developer accounts are never exempted by tenant-level company settings.
 */
export function resolveEffectiveStaffMfaRequired(
  policy: StaffMfaPolicy,
  user: { id: string; role?: string | null },
): boolean {
  if (user.role === 'developer') return true;
  const override = getStaffMfaOverride(policy, user.id);
  if (override === 'disabled') return false;
  if (override === 'required') return true;
  return policy.companyEnabled;
}

/**
 * Determines whether login must challenge an enrolled TOTP secret.
 * Missing secrets are handled separately by hosted enrollment checks.
 */
export function shouldChallengeTotpAtLogin(
  policy: StaffMfaPolicy,
  user: { id: string; role?: string | null; totpSecret: string | null | undefined },
): boolean {
  if (!user.totpSecret) return false;
  return resolveEffectiveStaffMfaRequired(policy, user);
}

export function applyCompanyMfaPolicy(
  policy: StaffMfaPolicy,
  companyEnabled: boolean,
  actorUserId: string,
  now = new Date(),
): StaffMfaPolicy {
  return {
    ...policy,
    companyEnabled,
    updatedAt: now.toISOString(),
    updatedByUserId: actorUserId,
  };
}

export function applyStaffMfaOverride(
  policy: StaffMfaPolicy,
  targetUserId: string,
  override: StaffMfaOverride,
  actorUserId: string,
  now = new Date(),
): StaffMfaPolicy {
  const nextOverrides = { ...policy.staffOverrides };
  if (override === 'inherit') {
    delete nextOverrides[targetUserId];
  } else {
    nextOverrides[targetUserId] = override;
  }
  return {
    ...policy,
    staffOverrides: nextOverrides,
    updatedAt: now.toISOString(),
    updatedByUserId: actorUserId,
  };
}

export async function readStaffMfaPolicyInTx(
  db: ReadDbClient,
  tenantId: string,
): Promise<StaffMfaPolicy> {
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: STAFF_MFA_POLICY_KEY } },
    select: { value: true },
  });
  return parseStaffMfaPolicy(row?.value);
}

export async function saveCompanyMfaPolicyInTx(
  tx: DbClient,
  actor: { tenantId: string; userId: string; role: string },
  companyEnabled: boolean,
  now = new Date(),
): Promise<StaffMfaPolicy> {
  if (actor.role !== 'superadmin' && actor.role !== 'developer') {
    throw new Error('MFA_POLICY_FORBIDDEN');
  }
  const previous = await readStaffMfaPolicyInTx(tx, actor.tenantId);
  const next = applyCompanyMfaPolicy(previous, companyEnabled, actor.userId, now);
  const serialized = JSON.stringify(next);
  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: STAFF_MFA_POLICY_KEY } },
    update: { value: serialized, group: STAFF_MFA_POLICY_GROUP },
    create: {
      tenantId: actor.tenantId,
      key: STAFF_MFA_POLICY_KEY,
      value: serialized,
      group: STAFF_MFA_POLICY_GROUP,
    },
  });
  await tx.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'staff_mfa_company_policy_updated',
      entityType: 'app_setting',
      entityId: STAFF_MFA_POLICY_KEY,
      oldValue: JSON.stringify({ companyEnabled: previous.companyEnabled }),
      newValue: JSON.stringify({ companyEnabled: next.companyEnabled }),
    },
  });
  return next;
}

export async function saveStaffMfaOverrideInTx(
  tx: DbClient,
  actor: { tenantId: string; userId: string; role: string; appType?: string },
  input: { targetUserId: string; override: StaffMfaOverride },
  now = new Date(),
): Promise<StaffMfaPolicy> {
  if (actor.role !== 'superadmin' && actor.role !== 'developer') {
    throw new Error('MFA_POLICY_FORBIDDEN');
  }
  const target = await tx.user.findFirst({
    where: {
      id: input.targetUserId,
      tenantId: actor.tenantId,
      deletedAt: null,
      role: { not: 'developer' },
      ...(actor.appType ? { appType: actor.appType } : {}),
    },
    select: { id: true, username: true, role: true },
  });
  if (!target) {
    throw new Error('MFA_POLICY_STAFF_NOT_FOUND');
  }
  const previous = await readStaffMfaPolicyInTx(tx, actor.tenantId);
  const previousOverride = getStaffMfaOverride(previous, target.id);
  const next = applyStaffMfaOverride(previous, target.id, input.override, actor.userId, now);
  const serialized = JSON.stringify(next);
  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: STAFF_MFA_POLICY_KEY } },
    update: { value: serialized, group: STAFF_MFA_POLICY_GROUP },
    create: {
      tenantId: actor.tenantId,
      key: STAFF_MFA_POLICY_KEY,
      value: serialized,
      group: STAFF_MFA_POLICY_GROUP,
    },
  });
  await tx.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'staff_mfa_override_updated',
      entityType: 'user',
      entityId: target.id,
      oldValue: JSON.stringify({ username: target.username, override: previousOverride }),
      newValue: JSON.stringify({ username: target.username, override: input.override }),
    },
  });
  return next;
}
