import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { readStaffMfaPolicyInTx, getStaffMfaOverride, resolveEffectiveStaffMfaRequired } from '@/lib/mfaPolicy';
import { roleRank, type RoleBearer } from '@/lib/roles';
import { envReviewerRole, isAuthorityGrantActive, readAuthorityGrantsInTx } from './authority';
import { getNidhiHostedProfile } from './edition';

type StaffAccount = RoleBearer & { id: string; tenantId: string };

export async function requiresHostedNidhiStaffMfaInTx(
  db: Prisma.TransactionClient,
  user: StaffAccount,
  now = new Date(),
): Promise<boolean> {
  if (!getNidhiHostedProfile()) return false;
  const policy = await readStaffMfaPolicyInTx(db, user.tenantId);
  if (!resolveEffectiveStaffMfaRequired(policy, user)) return false;
  if (getStaffMfaOverride(policy, user.id) === 'required') return true;
  if (roleRank(user) >= roleRank({ role: 'admin' }) || envReviewerRole(user.id)) return true;
  const grants = await readAuthorityGrantsInTx(db, user.tenantId);
  return grants.some((grant) => grant.userId === user.id && isAuthorityGrantActive(grant, grant.branchId, now));
}

export function nidhiStaffMfaProof(secret: string) {
  return createHash('sha256').update('nidhi-staff-mfa:').update(secret).digest('hex');
}

export async function hasRequiredHostedNidhiStaffMfaInTx(
  db: Prisma.TransactionClient,
  user: StaffAccount & { totpSecret: string | null },
  proof: unknown,
): Promise<boolean> {
  if (!await requiresHostedNidhiStaffMfaInTx(db, user)) return true;
  return Boolean(user.totpSecret && proof === nidhiStaffMfaProof(user.totpSecret));
}
