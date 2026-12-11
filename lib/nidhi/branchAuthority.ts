import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { nidhiMoney } from './approvalIntent';
import { isNidhiSandboxLedgerWriteAllowed } from './edition';
import { evaluateBranchAuthorityLimit } from './orgGovernance';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from './policyStore';

export const NIDHI_BRANCH_LIMITS_PREFIX = 'nidhi_branch_limits:';
export const NIDHI_BRANCH_AUTHORITY_APPROVAL = 'nidhi_branch_authority_exception';
const checkerRole = 'nidhi_policy_checker';
const scopeOf = ({ tenantId, appType, branchId }: NidhiPolicyActor) => ({ tenantId, appType, branchId });
const hash = (payload: unknown) => createHash('sha256').update(JSON.stringify(payload)).digest('hex');

const limitSchema = z.object({
  version: z.number().int().positive(),
  maxMakerAmount: nidhiMoney,
  maxCashAmount: nidhiMoney,
  effectiveFrom: z.iso.date(),
  effectiveUntil: z.iso.date().optional(),
  approved: z.boolean(),
  revoked: z.boolean().optional(),
  reason: z.string().optional(),
});

export async function readNidhiBranchLimitVersions(tx: Prisma.TransactionClient, scope: ReturnType<typeof scopeOf>) {
  const row = await tx.appSetting.findUnique({
    where: { tenantId_key: { tenantId: scope.tenantId, key: `${NIDHI_BRANCH_LIMITS_PREFIX}${scope.branchId}` } },
    select: { value: true },
  });
  if (!row) return [];
  try {
    return z.array(limitSchema).parse(JSON.parse(row.value));
  } catch {
    throw new Error('NIDHI_BRANCH_LIMIT_INVALID');
  }
}

function pickEffectiveLimit(versions: z.infer<typeof limitSchema>[], day: string) {
  return versions
    .filter((version) =>
      version.approved &&
      !version.revoked &&
      version.effectiveFrom <= day &&
      (!version.effectiveUntil || day <= version.effectiveUntil),
    )
    .sort((left, right) => right.effectiveFrom.localeCompare(left.effectiveFrom) || right.version - left.version)[0];
}

const reviewSchema = z.object({
  action: z.string(),
  subject: z.string(),
  amount: nidhiMoney,
  cash: nidhiMoney,
  version: z.number().int().positive(),
  limitHash: z.string(),
  authorityDay: z.iso.date(),
});

type Review = z.infer<typeof reviewSchema>;
type Request = {
  id: string;
  actor: NidhiPolicyActor;
  requesterId: string;
  detail: Review;
};

export class NidhiBranchAuthorityRequired extends Error {
  constructor(readonly request: Request) {
    super('NIDHI_BRANCH_AUTHORITY_APPROVAL_REQUIRED');
  }
}

export function readBranchAuthorityReview(note: string | null): Review | null {
  try {
    return reviewSchema.parse(JSON.parse(note ?? 'null'));
  } catch {
    return null;
  }
}

export async function requireNidhiBranchAuthority(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  input: { action: string; subject: string; intent: string; requesterId: string; amount: Prisma.Decimal; cash: Prisma.Decimal },
) {
  const scope = scopeOf(actor);
  const authorityDay = formatBusinessDate(new Date());
  const [versions, mandatorySetting] = await Promise.all([
    readNidhiBranchLimitVersions(tx, scope),
    tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: scope.tenantId, key: 'nidhi_branch_limits_mandatory' } },
      select: { value: true },
    }),
  ]);
  const limit = pickEffectiveLimit(versions, authorityDay);
  if (!limit) {
    if (versions.length > 0 || mandatorySetting?.value === '1') {
      throw new Error('NIDHI_BRANCH_AUTHORITY_LIMIT_REQUIRED');
    }
    return;
  }
  if (evaluateBranchAuthorityLimit(input.amount.toFixed(2), limit, authorityDay).withinLimit &&
      evaluateBranchAuthorityLimit(input.cash.toFixed(2), {
        ...limit, maxMakerAmount: limit.maxCashAmount,
      }, authorityDay).withinLimit) return;
  const detail = {
    action: input.action, subject: input.subject, amount: input.amount.toFixed(2), cash: input.cash.toFixed(2),
    version: limit.version, limitHash: hash(limit), authorityDay,
  };
  const id = `nidhi-limit-${hash({ ...scope, ...detail, intent: input.intent, requesterId: input.requesterId })}`;
  const approval = await tx.accountingApproval.findFirst({
    where: {
      ...scope, id, entityType: NIDHI_BRANCH_AUTHORITY_APPROVAL, entityId: input.subject,
      approverRole: checkerRole, requestedById: input.requesterId,
    },
    select: { status: true, approvedById: true },
  });
  if (approval?.status === 'executed') throw new Error('NIDHI_BRANCH_AUTHORITY_APPROVAL_CONSUMED');
  if (approval?.status !== 'approved' || !approval.approvedById || approval.approvedById === input.requesterId) {
    throw new NidhiBranchAuthorityRequired({ id, actor, requesterId: input.requesterId, detail });
  }
  const approver = await tx.user.findFirst({
    where: { id: approval.approvedById, tenantId: scope.tenantId, appType: scope.appType, status: 'active', deletedAt: null },
    select: { role: true },
  });
  if (!approver) throw new Error('NIDHI_BRANCH_AUTHORITY_APPROVAL_STALE');
  await assertSandboxPolicyAuthority(tx, { ...scope, userId: approval.approvedById, role: approver.role }, 'check');
  const claimed = await tx.accountingApproval.updateMany({
    where: { ...scope, id, status: 'approved' },
    data: { status: 'executed' },
  });
  if (claimed.count !== 1) throw new Error('NIDHI_BRANCH_AUTHORITY_APPROVAL_CONSUMED');
}

// Called after the original money transaction rolls back. Only the review record can commit here.
export function queueNidhiBranchAuthorityReview({ id, actor, requesterId, detail }: Request) {
  if (!isNidhiSandboxLedgerWriteAllowed()) throw new Error('NIDHI_LEDGER_DISABLED');
  return prisma.$transaction(async (tx) => {
    const scope = scopeOf(actor);
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenantId} FOR UPDATE`;
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const existing = await tx.accountingApproval.findFirst({ where: { ...scope, id }, select: { id: true } });
    if (existing) return;
    await tx.accountingApproval.create({ data: {
      ...scope, id, entityType: NIDHI_BRANCH_AUTHORITY_APPROVAL, entityId: detail.subject,
      amount: detail.amount, approverRole: checkerRole, requestedById: requesterId,
      reviewNote: JSON.stringify(detail),
    } });
    await tx.auditLog.create({ data: {
      tenantId: scope.tenantId, userId: actor.userId, action: 'nidhi_branch_authority_requested',
      entityType: NIDHI_BRANCH_AUTHORITY_APPROVAL, entityId: id,
      newValue: JSON.stringify({ ...scope, requestedById: requesterId, ...detail }),
    } });
  });
}

export async function approveNidhiBranchAuthority(actor: NidhiPolicyActor, id: string) {
  if (!isNidhiSandboxLedgerWriteAllowed()) throw new Error('NIDHI_LEDGER_DISABLED');
  return prisma.$transaction(async (tx) => {
    const scope = scopeOf(actor);
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenantId} FOR UPDATE`;
    await assertSandboxPolicyAuthority(tx, actor, 'check');
    const request = await tx.accountingApproval.findFirst({
      where: { ...scope, id, entityType: NIDHI_BRANCH_AUTHORITY_APPROVAL, approverRole: checkerRole },
    });
    if (!request) throw new Error('NIDHI_BRANCH_AUTHORITY_APPROVAL_NOT_FOUND');
    if (request.requestedById === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    const detail = readBranchAuthorityReview(request.reviewNote);
    const day = formatBusinessDate(new Date());
    const limit = pickEffectiveLimit(await readNidhiBranchLimitVersions(tx, scope), day);
    if (!detail || detail.authorityDay !== day || !limit || detail.limitHash !== hash(limit)) {
      throw new Error('NIDHI_BRANCH_AUTHORITY_APPROVAL_STALE');
    }
    if (request.status === 'approved' && request.approvedById === actor.userId) return { id, status: request.status };
    const approved = await tx.accountingApproval.updateMany({
      where: { ...scope, id, status: 'pending' },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    if (approved.count !== 1) throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');
    await tx.auditLog.create({ data: {
      tenantId: scope.tenantId, userId: actor.userId, action: 'nidhi_branch_authority_approved',
      entityType: NIDHI_BRANCH_AUTHORITY_APPROVAL, entityId: id,
      newValue: JSON.stringify({ ...scope, requestedById: request.requestedById, ...detail }),
    } });
    return { id, status: 'approved' };
  });
}
