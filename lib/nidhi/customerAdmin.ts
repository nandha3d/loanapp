import 'server-only';

import { compare, hash } from 'bcryptjs';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { getNidhiActivationReadiness } from '@/lib/nidhi/activation';
import { readAuthorityGrantsInTx, resolveNidhiStaffAuthoritiesInTx } from '@/lib/nidhi/authority';
import { listOrgGovernanceOverview } from '@/lib/nidhi/orgLifecycle';
import { getDepositReadiness } from '@/lib/nidhi/deposits/policyRevisions';
import {
  getNidhiEdition,
  isNidhiSandboxRuntimeAllowed,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
} from '@/lib/nidhi/edition';
import { revokeAllSessionsForUser } from '@/lib/playStaff/maintenance';

const COMPANY_PROFILE_KEY = 'nidhi_company_profile';
const SESSION_REVOKED_KEY_PREFIX = 'nidhi_session_revoked_at:';

export type NidhiCompanyProfile = {
  legalName: string;
  registrationNumber: string;
  address: string;
  supportEmail: string;
  supportPhone: string;
  timezone: string;
  fiscalYearStartMonth: number;
};

type StaffActor = {
  tenantId: string;
  appType: string;
  role: string;
  userId: string;
  branchId: string;
};

function parseCompanyProfile(raw: string | null | undefined, fallbackName: string): NidhiCompanyProfile {
  const defaults: NidhiCompanyProfile = {
    legalName: fallbackName,
    registrationNumber: '',
    address: '',
    supportEmail: '',
    supportPhone: '',
    timezone: 'Asia/Kolkata',
    fiscalYearStartMonth: 4,
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<NidhiCompanyProfile>;
    const month = typeof parsed.fiscalYearStartMonth === 'number' &&
      parsed.fiscalYearStartMonth >= 1 &&
      parsed.fiscalYearStartMonth <= 12
      ? Math.trunc(parsed.fiscalYearStartMonth)
      : 4;
    return {
      legalName: typeof parsed.legalName === 'string' && parsed.legalName.trim() ? parsed.legalName.trim() : fallbackName,
      registrationNumber: typeof parsed.registrationNumber === 'string' ? parsed.registrationNumber.trim() : '',
      address: typeof parsed.address === 'string' ? parsed.address.trim() : '',
      supportEmail: typeof parsed.supportEmail === 'string' ? parsed.supportEmail.trim() : '',
      supportPhone: typeof parsed.supportPhone === 'string' ? parsed.supportPhone.trim() : '',
      timezone: typeof parsed.timezone === 'string' && parsed.timezone.trim() ? parsed.timezone.trim() : 'Asia/Kolkata',
      fiscalYearStartMonth: month,
    };
  } catch {
    return defaults;
  }
}

export async function getNidhiCompanyAdminWorkspace(actor: StaffActor) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }

  const businessDate = formatBusinessDate(new Date());
  const [tenant, profileRow, branches, readiness, orgGovernance, depositReadiness] = await Promise.all([
    prisma.tenant.findFirst({
      where: { id: edition.tenantId, status: 'active', deletedAt: null },
      select: { id: true, name: true, slug: true },
    }),
    prisma.appSetting.findUnique({
      where: { tenantId_key: { tenantId: edition.tenantId, key: COMPANY_PROFILE_KEY } },
      select: { value: true },
    }),
    prisma.branch.findMany({
      where: { tenantId: edition.tenantId, status: 'active', deletedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true, status: true },
    }),
    getNidhiActivationReadiness(),
    listOrgGovernanceOverview(edition.tenantId, actor.branchId, actor, businessDate),
    getDepositReadiness(
      { tenantId: edition.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId, userId: actor.userId, role: actor.role },
      businessDate,
    ),
  ]);

  if (!tenant) throw new Error('NIDHI_TENANT_NOT_FOUND');

  return {
    tenant,
    profile: parseCompanyProfile(profileRow?.value, tenant.name),
    branches,
    readiness,
    orgGovernance,
    depositReadiness,
    productionFinancialExecution: false as const,
  };
}

export async function updateNidhiCompanyProfile(
  actor: StaffActor,
  input: {
    legalName: string;
    registrationNumber?: string;
    address?: string;
    supportEmail?: string;
    supportPhone?: string;
    timezone?: string;
    fiscalYearStartMonth: number;
  },
) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }

  const nextProfile: NidhiCompanyProfile = {
    legalName: input.legalName.trim(),
    registrationNumber: (input.registrationNumber ?? '').trim(),
    address: (input.address ?? '').trim(),
    supportEmail: (input.supportEmail ?? '').trim().toLowerCase(),
    supportPhone: (input.supportPhone ?? '').trim(),
    timezone: (input.timezone ?? 'Asia/Kolkata').trim() || 'Asia/Kolkata',
    fiscalYearStartMonth: Math.trunc(input.fiscalYearStartMonth),
  };

  if (nextProfile.legalName.length < 2 || nextProfile.fiscalYearStartMonth < 1 || nextProfile.fiscalYearStartMonth > 12) {
    throw new Error('NIDHI_COMPANY_INPUT_INVALID');
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: edition.tenantId, key: COMPANY_PROFILE_KEY } },
      select: { value: true },
    });

    await tx.tenant.update({
      where: { id: edition.tenantId },
      data: { name: nextProfile.legalName },
    });

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: edition.tenantId, key: COMPANY_PROFILE_KEY } },
      update: { value: JSON.stringify(nextProfile), group: 'nidhi_company' },
      create: {
        tenantId: edition.tenantId,
        key: COMPANY_PROFILE_KEY,
        value: JSON.stringify(nextProfile),
        group: 'nidhi_company',
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_company_profile_updated',
        entityType: 'tenant',
        entityId: edition.tenantId,
        oldValue: existing?.value ?? null,
        newValue: JSON.stringify(nextProfile),
      },
    });

    return nextProfile;
  });
}

export async function getNidhiOwnProfile(actor: StaffActor) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor)) {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }

  const now = new Date();
  const [user, branch, authority, grants] = await Promise.all([
    prisma.user.findFirst({
      where: {
        id: actor.userId,
        tenantId: edition.tenantId,
        appType: NIDHI_APP_TYPE,
        status: 'active',
        deletedAt: null,
      },
      select: { id: true, name: true, username: true, email: true, phone: true, role: true, totpSecret: true },
    }),
    prisma.branch.findFirst({
      where: { id: actor.branchId, tenantId: edition.tenantId, status: 'active', deletedAt: null },
      select: { id: true, name: true, code: true },
    }),
    resolveNidhiStaffAuthoritiesInTx(prisma, actor, now),
    readAuthorityGrantsInTx(prisma, edition.tenantId),
  ]);

  if (!user || !branch) throw new Error('NIDHI_STAFF_NOT_FOUND');

  const { totpSecret, ...publicUser } = user;
  return {
    user: publicUser,
    authenticatorEnabled: Boolean(totpSecret),
    activeBranch: branch,
    financialAuthority: {
      reviewerRole: authority.reviewerRole,
      isTeller: authority.isTeller,
    },
    activeGrants: authority.activeGrants.map((g) => ({
      id: g.id,
      role: g.role,
      branchId: g.branchId,
      expiresAt: g.expiresAt,
      reason: g.reason,
      isDelegation: g.isDelegation,
    })),
    totalHistoricalGrants: grants.filter((g) => g.userId === user.id).length,
  };
}

export async function changeOwnNidhiPassword(
  actor: StaffActor,
  input: { currentPassword: string; newPassword: string },
) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor)) {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  if (!input.currentPassword || input.newPassword.length < 8) {
    throw new Error('NIDHI_PASSWORD_INPUT_INVALID');
  }

  const user = await prisma.user.findFirst({
    where: {
      id: actor.userId,
      tenantId: edition.tenantId,
      appType: NIDHI_APP_TYPE,
      status: 'active',
      deletedAt: null,
    },
    select: { id: true, username: true, passwordHash: true },
  });
  if (!user?.passwordHash) throw new Error('NIDHI_CURRENT_PASSWORD_INVALID');

  const matches = await compare(input.currentPassword, user.passwordHash);
  if (!matches) throw new Error('NIDHI_CURRENT_PASSWORD_INVALID');

  const nextHash = await hash(input.newPassword, 12);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash },
    });

    await revokeAllSessionsForUser(tx, { tenantId: edition.tenantId, userId: user.id, now });
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: edition.tenantId, key: `${SESSION_REVOKED_KEY_PREFIX}${user.id}` } },
      update: { value: String(now.getTime()), group: 'nidhi_auth' },
      create: {
        tenantId: edition.tenantId,
        key: `${SESSION_REVOKED_KEY_PREFIX}${user.id}`,
        value: String(now.getTime()),
        group: 'nidhi_auth',
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: user.id,
        action: 'nidhi_password_changed',
        entityType: 'user',
        entityId: user.id,
        newValue: JSON.stringify({ username: user.username, changedAt: now.toISOString() }),
      },
    });
  });

  return { changed: true as const, revokedAt: now.toISOString() };
}

export async function revokeOwnOtherSessions(actor: StaffActor) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor)) {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await revokeOwnNidhiSessionsInTx(tx, actor, now);
    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_staff_sessions_revoked',
        entityType: 'user',
        entityId: actor.userId,
        newValue: JSON.stringify({ selfService: true, revokedAt: now.toISOString() }),
      },
    });
  });
  return { revokedAt: now.toISOString() };
}

export async function revokeOwnNidhiSessionsInTx(tx: Prisma.TransactionClient, actor: StaffActor, now = new Date()) {
  const { tenantId, userId } = actor;
  const key = `${SESSION_REVOKED_KEY_PREFIX}${userId}`;
  const value = String(now.getTime());
  await revokeAllSessionsForUser(tx, { tenantId, userId, now });
  await tx.appSetting.upsert({
    where: { tenantId_key: { tenantId, key } },
    update: { value, group: 'nidhi_auth' },
    create: { tenantId, key, value, group: 'nidhi_auth' },
  });
}
