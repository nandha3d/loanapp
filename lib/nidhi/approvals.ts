import crypto from 'node:crypto';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { assertSandboxPolicyAuthority, sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';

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

/**
 * Authoritative server-side approval evaluator:
 * Derives checkerId and checkerRole from the authenticated server User record,
 * and loads the pending ApprovalRequest from DB instead of trusting caller data.
 */
export async function evaluateNidhiApprovalFromServer(
  scope: { tenantId: string; appType: string; branchId: string; userId: string },
  input: {
    approvalRequestId: string;
    action: 'APPROVE' | 'REJECT';
  },
) {
  if (scope.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_INVALID_APP_SCOPE');
  }

  const checker = await prisma.user.findFirst({
    where: {
      id: scope.userId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      status: 'active',
      deletedAt: null,
    },
    select: { id: true, role: true },
  });
  if (!checker || !['admin', 'superadmin'].includes(checker.role)) {
    throw new Error('NIDHI_CHECKER_ROLE_REVOKED');
  }
  await prisma.$transaction(tx => assertSandboxPolicyAuthority(tx, { ...scope, role: checker.role }, 'evaluate'));

  const reqRecord = await prisma.approvalRequest.findFirst({
    where: {
      id: input.approvalRequestId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      requestedBy: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, status: 'active', deletedAt: null },
    },
    select: {
      id: true,
      tenantId: true,
      requestType: true,
      entityType: true,
      entityId: true,
      requestedById: true,
      requestedChanges: true,
      status: true,
    },
  });
  if (!reqRecord) {
    throw new Error('NIDHI_APPROVAL_REQUEST_NOT_FOUND');
  }

  if (reqRecord.entityType === 'loan') {
    const subject = await prisma.loan.findFirst({
      where: {
        id: reqRecord.entityId,
        tenantId: scope.tenantId,
        appType: scope.appType,
        branchId: scope.branchId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!subject) throw new Error('NIDHI_APPROVAL_REQUEST_NOT_FOUND');
  }
  if (reqRecord.requestedById === checker.id) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
  if (sandboxPolicyReviewerRole(checker.id) !== 'checker') throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');

  let payloadObj: Record<string, unknown> = {};
  try {
    const parsedChanges = JSON.parse(reqRecord.requestedChanges);
    if (parsedChanges && typeof parsedChanges === 'object' && !Array.isArray(parsedChanges)) {
      payloadObj = parsedChanges as Record<string, unknown>;
    }
  } catch {
    payloadObj = { raw: reqRecord.requestedChanges };
  }
  const payloadHash = computeCanonicalPayloadHash(payloadObj);

  const mappedStatus: NidhiApprovalStatus =
    reqRecord.status === 'pending'
      ? 'PENDING'
      : reqRecord.status === 'approved'
        ? 'APPROVED'
        : reqRecord.status === 'rejected'
          ? 'REJECTED'
          : 'EXPIRED';

  const resourceMap: Record<string, NidhiApprovalResourceType> = {
    loan_sanction: 'LOAN_SANCTION',
    lien_release: 'LIEN_RELEASE',
    reversal: 'REVERSAL',
    payout_export: 'PAYOUT_EXPORT',
    business_day_close: 'BUSINESS_DAY_CLOSE',
  };

  const decision = evaluateApprovalAction({
    request: {
      id: reqRecord.id,
      tenantId: reqRecord.tenantId,
      branchId: scope.branchId,
      resourceType: resourceMap[reqRecord.requestType] ?? 'POLICY_CHANGE',
      resourceId: reqRecord.entityId ?? reqRecord.id,
      makerId: reqRecord.requestedById ?? '',
      payloadHash,
      policyVersionCode: 'SERVER_VERIFIED',
      status: mappedStatus,
    },
    checkerId: checker.id,
    checkerRole: checker.role,
    action: input.action,
    currentPayload: payloadObj,
  });

  const nextDbStatus = input.action === 'APPROVE' ? 'approved' : 'rejected';
  await prisma.$transaction(async (tx) => {
    await tx.approvalRequest.update({
      where: { id: reqRecord.id },
      data: {
        status: nextDbStatus,
        reviewedById: checker.id,
        reviewedAt: new Date(),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: scope.tenantId,
        userId: checker.id,
        action: `nidhi_approval_${nextDbStatus}`,
        entityType: reqRecord.entityType,
        entityId: reqRecord.entityId,
        oldValue: reqRecord.status,
        newValue: JSON.stringify({ approvalRequestId: reqRecord.id, status: nextDbStatus, payloadHash }),
      },
    });
  });

  return { ...decision, executionAllowed: false as const, intentBound: false as const, reviewRequired: false as const };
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
