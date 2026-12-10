import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { assertSandboxPolicyAuthority } from '@/lib/nidhi/policyStore';

export type NidhiApprovalResourceType =
  | 'MEMBERSHIP'
  | 'SHARE_ALLOTMENT'
  | 'DEPOSIT_OPENING'
  | 'LOAN_SANCTION'
  | 'LIEN_RELEASE'
  | 'REVERSAL'
  | 'PAYOUT_EXPORT'
  | 'BANK_BENEFICIARY'
  | 'CASH_VARIANCE'
  | 'BUSINESS_DAY_CLOSE'
  | 'POLICY_CHANGE';

export type NidhiApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export function computeCanonicalPayloadHash(payload: Record<string, unknown>): string {
  const keys = Object.keys(payload).sort();
  const ordered: Record<string, unknown> = {};
  for (const key of keys) ordered[key] = payload[key];
  return crypto.createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
}

export interface NidhiApprovalRequestRecord {
  id: string;
  tenantId: string;
  branchId: string;
  resourceType: NidhiApprovalResourceType;
  resourceId: string;
  makerId: string;
  payloadHash: string;
  policyVersionCode: string;
  status: NidhiApprovalStatus;
}

export function evaluateApprovalAction(input: {
  request: NidhiApprovalRequestRecord;
  checkerId: string;
  checkerRole: string;
  checkerRoleRevoked?: boolean;
  action: 'APPROVE' | 'REJECT';
  currentPayload: Record<string, unknown>;
}) {
  if (input.checkerRole === 'READ_ONLY') {
    throw new Error('NIDHI_READ_ONLY_ROLE_CANNOT_APPROVE');
  }
  if (input.checkerRoleRevoked === true) {
    throw new Error('NIDHI_CHECKER_ROLE_REVOKED');
  }
  if (input.request.status !== 'PENDING') {
    throw new Error(`NIDHI_APPROVAL_ALREADY_DECIDED:${input.request.status}`);
  }
  if (input.request.makerId === input.checkerId) {
    throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
  }

  const currentHash = computeCanonicalPayloadHash(input.currentPayload);
  if (currentHash !== input.request.payloadHash) {
    throw new Error('NIDHI_STALE_APPROVAL_PAYLOAD_MODIFIED');
  }

  return {
    requestId: input.request.id,
    previousStatus: input.request.status,
    nextStatus: (input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED') as NidhiApprovalStatus,
    checkerId: input.checkerId,
    verifiedPayloadHash: currentHash,
  };
}

export function buildBulkApprovalBatch(
  requests: Array<{ id: string; resourceType: NidhiApprovalResourceType; amount: string; payloadHash: string }>,
) {
  if (!Array.isArray(requests) || requests.length === 0) {
    throw new Error('NIDHI_BULK_BATCH_EMPTY');
  }
  const items = requests.map((r) => ({
    id: r.id,
    resourceType: r.resourceType,
    amount: r.amount,
    payloadHash: r.payloadHash,
  }));
  const batchHash = crypto.createHash('sha256').update(JSON.stringify(items)).digest('hex');
  return {
    itemCount: items.length,
    batchHash,
    items,
  };
}

export type NidhiExceptionCategory =
  | 'CASH_VARIANCE'
  | 'STALE_GOLD_VALUATION'
  | 'ORPHAN_PENDING_PAYMENT'
  | 'UNCLAIMED_MATURITY'
  | 'LIEN_CONFLICT'
  | 'RECONCILIATION_IMBALANCE'
  | 'DELAYED_STATUTORY_WORKPAPER'
  | 'FAILED_PAYOUT';

export interface NidhiExceptionEvent {
  sourceEventId: string;
  category: NidhiExceptionCategory;
  branchId: string;
  owner: string;
  ageDays: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  nextAction: string;
  amount?: string;
}

export function buildExceptionCentreQueue(events: NidhiExceptionEvent[]) {
  const deduped = new Map<string, NidhiExceptionEvent>();
  for (const ev of events) {
    if (!deduped.has(ev.sourceEventId)) {
      deduped.set(ev.sourceEventId, ev);
    }
  }
  const items = Array.from(deduped.values());
  return {
    totalExceptions: items.length,
    criticalCount: items.filter((i) => i.severity === 'CRITICAL').length,
    items,
  };
}

export function buildDirectorWorkspaceSummary(input: {
  asOfDate: string;
  auditedValuesDate: string | null;
  auditedNetOwnedFunds: string | null;
  currentUnauditedDeposits: string;
  currentUnauditedLoans: string;
  pendingApprovalsCount: number;
  exceptionsCount: number;
  canApproveFinancials?: boolean;
}) {
  const dataQuality =
    !input.auditedValuesDate || !input.auditedNetOwnedFunds
      ? ('STALE_OR_INCOMPLETE' as const)
      : ('COMPLETE' as const);

  return {
    readOnlyByDefault: true as const,
    canApproveFinancials: Boolean(input.canApproveFinancials),
    asOfDate: input.asOfDate,
    dataQuality,
    auditedValues: {
      auditedValuesDate: input.auditedValuesDate,
      netOwnedFunds: input.auditedNetOwnedFunds,
    },
    currentUnauditedValues: {
      depositsOutstanding: input.currentUnauditedDeposits,
      loansOutstanding: input.currentUnauditedLoans,
    },
    pendingApprovalsCount: input.pendingApprovalsCount,
    exceptionsCount: input.exceptionsCount,
  };
}

export const nidhiReviewRequestKinds = {
  OR: [
    { entityType: 'loan', requestType: { in: ['loan_sanction', 'post_release_recovery_exception'] } },
    { entityType: 'nidhi_cheque_instrument', requestType: 'cheque_return_reconciliation_exception' },
  ],
} satisfies Prisma.ApprovalRequestWhereInput;

export function nidhiReviewRequestScope(scope: { tenantId: string; appType: string; branchId: string }) {
  const branchStaff = {
    tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'active', deletedAt: null,
  };
  return {
    tenantId: scope.tenantId,
    appType: scope.appType,
    AND: [
      nidhiReviewRequestKinds,
      { OR: [{ requestedBy: branchStaff }, { nidhiAssignee: branchStaff }] },
    ],
  } satisfies Prisma.ApprovalRequestWhereInput;
}

export async function findScopedNidhiReviewSubject(
  db: Prisma.TransactionClient,
  scope: { tenantId: string; appType: string; branchId: string },
  request: { entityType: string; entityId: string },
) {
  const where = {
    id: request.entityId,
    tenantId: scope.tenantId,
    appType: scope.appType,
    branchId: scope.branchId,
  };
  if (request.entityType === 'loan') {
    return db.loan.findFirst({ where: { ...where, deletedAt: null }, select: { id: true, loanCode: true } });
  }
  if (request.entityType === 'nidhi_cheque_instrument') {
    return db.nidhiChequeInstrument.findFirst({ where, select: { id: true, chequeNumber: true } });
  }
  return null;
}

/** Record an acknowledgment. Financial execution uses canonical, separately bound decisions. */
export async function evaluateNidhiApprovalFromServer(
  scope: { tenantId: string; appType: string; branchId: string; userId: string },
  input: { approvalRequestId: string; action: 'APPROVE' | 'REJECT'; reviewNotes?: string; expectedPayloadHash?: string },
) {
  if (scope.appType !== NIDHI_APP_TYPE) throw new Error('NIDHI_INVALID_APP_SCOPE');

  return prisma.$transaction(async (tx) => {
    // Authority grants and revocations serialize on the same tenant row.
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenantId} FOR UPDATE`;
    const checker = await tx.user.findFirst({
      where: {
        id: scope.userId,
        tenantId: scope.tenantId,
        appType: scope.appType,
        role: { in: ['admin', 'superadmin'] },
        status: 'active',
        deletedAt: null,
      },
      select: { id: true, role: true },
    });
    if (!checker) throw new Error('NIDHI_CHECKER_ROLE_REVOKED');
    const actor = { ...scope, role: checker.role };
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');

    const where = { id: input.approvalRequestId, ...nidhiReviewRequestScope(scope) };
    const request = await tx.approvalRequest.findFirst({ where });
    if (!request || !await findScopedNidhiReviewSubject(tx, scope, request)) {
      throw new Error('NIDHI_APPROVAL_REQUEST_NOT_FOUND');
    }
    if (request.requestedById === checker.id || request.nidhiAssigneeId === checker.id) {
      throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    }
    await assertSandboxPolicyAuthority(tx, actor, 'check');
    if (request.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const currentHash = computeCanonicalPayloadHash({
      entityType: request.entityType,
      entityId: request.entityId,
      requestType: request.requestType,
      requestedById: request.requestedById,
      reason: request.reason ?? '',
    });
    if (input.expectedPayloadHash && input.expectedPayloadHash !== currentHash) {
      throw new Error('NIDHI_STALE_APPROVAL_PAYLOAD_MODIFIED');
    }

    const status = input.action === 'APPROVE' ? 'approved' : 'rejected';
    const reviewNotes = input.reviewNotes?.trim() || null;
    if (input.action === 'REJECT' && !reviewNotes) {
      throw new Error('NIDHI_REJECT_REASON_REQUIRED');
    }
    const transition = await tx.approvalRequest.updateMany({
      where: { ...where, status: 'pending', updatedAt: request.updatedAt },
      data: { status, reviewedById: checker.id, reviewedAt: new Date(), reviewNotes },
    });
    if (transition.count !== 1) throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');
    await tx.auditLog.create({
      data: {
        tenantId: scope.tenantId,
        userId: checker.id,
        action: `nidhi_approval_${status}`,
        entityType: request.entityType,
        entityId: request.entityId,
        oldValue: request.status,
        newValue: JSON.stringify({ approvalRequestId: request.id, status, reviewNotes }),
      },
    });
    return {
      requestId: request.id,
      previousStatus: 'PENDING' as const,
      nextStatus: input.action === 'APPROVE' ? 'APPROVED' as const : 'REJECTED' as const,
      checkerId: checker.id,
      executionAllowed: false as const,
      intentBound: false as const,
      reviewRequired: false as const,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function getNidhiOperationalQueueCounts(scope: {
  tenantId: string;
  appType: string;
  branchId: string;
}) {
  if (scope.appType !== NIDHI_APP_TYPE) throw new Error('NIDHI_INVALID_APP_SCOPE');
  const [
    pendingApprovals,
    heldLedgerDays,
    unknownPayoutAttempts,
    reviewSettlements,
    tellerExceptions,
  ] = await Promise.all([
    prisma.approvalRequest.count({
      where: {
        tenantId: scope.tenantId,
        appType: scope.appType,
        status: 'pending',
        requestedBy: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'active', deletedAt: null },
      },
    }),
    prisma.nidhiLedgerDay.count({
      where: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, held: true },
    }),
    prisma.nidhiPayoutAttempt.count({
      where: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'UNKNOWN' },
    }),
    prisma.nidhiDepositSettlement.count({
      where: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'REVIEW_REQUIRED' },
    }),
    prisma.nidhiTellerSession.count({
      where: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'EXCEPTION_REVIEW' },
    }),
  ]);
  return {
    pendingApprovals,
    heldLedgerDays,
    unknownPayoutAttempts,
    reviewSettlements,
    tellerExceptions,
    totalExceptions: heldLedgerDays + unknownPayoutAttempts + reviewSettlements + tellerExceptions,
  };
}
