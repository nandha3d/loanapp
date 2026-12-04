import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { type NidhiPolicyActor } from '@/lib/nidhi/policyStore';
import { nidhiPostingIntentRef, postNidhiSandboxEventInTx } from '@/lib/accounting/nidhiLedger';
import { planNidhiPosting, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { buildDedupKey, NIDHI_JOURNAL_SOURCE } from '@/lib/accounting/postingKeys';

export type NidhiPaymentMode = 'cash' | 'verified_upi' | 'cheque' | 'bank_transfer';
export type NidhiCollectionTargetType = 'loan' | 'rd_installment' | 'fd_installment' | 'fee';

export interface NidhiCollectionAllocationInput {
  targetType: NidhiCollectionTargetType;
  targetId: string;
  targetCode: string;
  amount: string;
  principalAmt?: string;
  interestAmt?: string;
  penaltyAmt?: string;
}

export interface NidhiCollectionQuoteInput {
  tenantId: string;
  branchId: string;
  customerId: string;
  collectorId: string;
  requestId: string;
  collectionDate: string; // YYYY-MM-DD
  paymentMode: NidhiPaymentMode;
  upiReference?: string;
  /** Server-derived only; never accepted from HTTP callers. */
  serverVerifiedDigitalSettlement?: boolean;
  /** Server-derived only from approved NidhiPolicyVersion; never accepted from HTTP callers. */
  serverAllowFieldDepositCollection?: boolean;
  isOfflineQueue?: boolean;
  offlineException?: string;
  allocations: NidhiCollectionAllocationInput[];
}

export interface NidhiConsolidatedReceipt {
  tenantId: string;
  appType: string;
  branchId: string;
  customerId: string;
  collectorId: string;
  requestId: string;
  collectionDate: string;
  paymentMode: NidhiPaymentMode;
  upiReference: string | null;
  totalAmount: string;
  cashHandoverEligibleAmount: string;
  verifiedDigitalAmount: string;
  pendingClearingAmount: string;
  idempotencyKey: string;
  intentHash: string;
  status: 'quoted' | 'offline_exception';
  offlineException: string | null;
  executionAllowed: false;
  allocations: Array<{
    targetType: NidhiCollectionTargetType;
    targetId: string;
    targetCode: string;
    amount: string;
    principalAmt: string;
    interestAmt: string;
    penaltyAmt: string;
  }>;
}

function parsePaise(value: string, field: string): bigint {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/.test(trimmed)) {
    throw new Error(`NIDHI_INVALID_AMOUNT:${field}`);
  }
  const [whole, frac = ''] = trimmed.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(frac.padEnd(2, '0'));
}

function formatPaise(paise: bigint): string {
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const sign = paise < zero ? '-' : '';
  const abs = paise < zero ? -paise : paise;
  const whole = abs / hundred;
  const frac = (abs % hundred).toString().padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function quoteCollection(input: NidhiCollectionQuoteInput): NidhiConsolidatedReceipt {
  if (
    !input.tenantId.trim() ||
    !input.branchId.trim() ||
    !input.customerId.trim() ||
    !input.collectorId.trim() ||
    !input.requestId.trim()
  ) {
    throw new Error('NIDHI_COLLECTION_SCOPE_REQUIRED');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.collectionDate)) {
    throw new Error('NIDHI_INVALID_COLLECTION_DATE');
  }
  if (!Array.isArray(input.allocations) || input.allocations.length === 0) {
    throw new Error('NIDHI_COLLECTION_ALLOCATIONS_REQUIRED');
  }

  if (
    input.paymentMode === 'verified_upi' &&
    (!input.upiReference?.trim() || input.serverVerifiedDigitalSettlement !== true)
  ) {
    throw new Error('NIDHI_UNVERIFIED_UPI_PROHIBITED');
  }

  const zero = BigInt(0);
  let totalPaise = zero;
  const normalizedAllocations = input.allocations.map((item, idx) => {
    if (
      (item.targetType === 'rd_installment' || item.targetType === 'fd_installment') &&
      input.serverAllowFieldDepositCollection !== true
    ) {
      throw new Error('NIDHI_FIELD_DEPOSIT_COLLECTION_DISABLED');
    }

    const amountPaise = parsePaise(item.amount, `allocations[${idx}].amount`);
    if (amountPaise <= zero) {
      throw new Error('NIDHI_COLLECTION_AMOUNT_MUST_BE_POSITIVE');
    }

    const hasBreakdown =
      item.principalAmt !== undefined || item.interestAmt !== undefined || item.penaltyAmt !== undefined;
    const pPaise = parsePaise(item.principalAmt ?? '0.00', `allocations[${idx}].principalAmt`);
    const iPaise = parsePaise(item.interestAmt ?? '0.00', `allocations[${idx}].interestAmt`);
    const penPaise = parsePaise(item.penaltyAmt ?? '0.00', `allocations[${idx}].penaltyAmt`);

    if (hasBreakdown && pPaise + iPaise + penPaise !== amountPaise) {
      throw new Error('NIDHI_ALLOCATION_BREAKDOWN_MISMATCH');
    }

    totalPaise += amountPaise;
    return {
      targetType: item.targetType,
      targetId: item.targetId,
      targetCode: item.targetCode,
      amount: formatPaise(amountPaise),
      principalAmt: formatPaise(pPaise),
      interestAmt: formatPaise(iPaise),
      penaltyAmt: formatPaise(penPaise),
    };
  });

  const totalAmount = formatPaise(totalPaise);

  // Requirement #10: cheque & unverified bank_transfer are NEVER confirmed digital collections.
  const isConfirmedDigital =
    input.paymentMode === 'verified_upi' ||
    (input.paymentMode === 'bank_transfer' && input.serverVerifiedDigitalSettlement === true);

  const cashHandoverEligibleAmount = input.paymentMode === 'cash' ? totalAmount : '0.00';
  const verifiedDigitalAmount = isConfirmedDigital ? totalAmount : '0.00';
  const pendingClearingAmount =
    input.paymentMode === 'cash' || isConfirmedDigital ? '0.00' : totalAmount;

  const canonicalIntent = {
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    customerId: input.customerId,
    collectorId: input.collectorId,
    requestId: input.requestId.trim(),
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    totalAmount,
    allocations: normalizedAllocations,
  };
  const intentHash = createHash('sha256').update(JSON.stringify(canonicalIntent)).digest('hex');
  const idempotencyKey =
    buildDedupKey(NIDHI_JOURNAL_SOURCE, input.tenantId, `${NIDHI_APP_TYPE}:collection:${input.requestId.trim()}`) ??
    intentHash;

  const hasOfflineException = Boolean(input.isOfflineQueue && input.offlineException?.trim());

  return {
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    customerId: input.customerId,
    collectorId: input.collectorId,
    requestId: input.requestId.trim(),
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    upiReference:
      input.paymentMode === 'verified_upi' || input.paymentMode === 'bank_transfer'
        ? input.upiReference?.trim() ?? null
        : null,
    totalAmount,
    cashHandoverEligibleAmount,
    verifiedDigitalAmount,
    pendingClearingAmount,
    idempotencyKey,
    intentHash,
    status: hasOfflineException ? 'offline_exception' : 'quoted',
    offlineException: hasOfflineException ? input.offlineException!.trim() : null,
    executionAllowed: false,
    allocations: normalizedAllocations,
  };
}

/**
 * Authoritative server-side collection quote:
 * - Verifies scoped Customer and Loan records in DB
 * - Checks BankStatementLine for UPI/bank_transfer verification (never trusts client boolean)
 * - Checks approved NidhiPolicyVersion for field deposit authorization
 */
export async function quoteNidhiCollectionFromServer(
  scope: { tenantId: string; appType: string; branchId: string; userId: string },
  input: {
    customerId: string;
    requestId: string;
    collectionDate: string;
    paymentMode: NidhiPaymentMode;
    upiReference?: string;
    isOfflineQueue?: boolean;
    offlineException?: string;
    allocations: Array<{
      targetType: NidhiCollectionTargetType;
      targetId: string;
      amount: string;
      principalAmt?: string;
      interestAmt?: string;
      penaltyAmt?: string;
    }>;
  },
): Promise<NidhiConsolidatedReceipt> {
  if (scope.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_INVALID_APP_SCOPE');
  }
  const now = new Date();

  const customer = await prisma.customer.findFirst({
    where: {
      id: input.customerId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      branchId: scope.branchId,
      status: 'active',
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!customer) throw new Error('NIDHI_CUSTOMER_NOT_FOUND_IN_SCOPE');

  const policyVersion = await prisma.nidhiPolicyVersion.findFirst({
    where: {
      tenantId: scope.tenantId,
      appType: scope.appType,
      appliesFrom: { lte: now },
      appliesUntil: { gt: now },
      approval: { isNot: null },
    },
    orderBy: { appliesFrom: 'desc' },
    select: { sourceRegister: true },
  });
  const params = (policyVersion?.sourceRegister ?? {}) as Record<string, unknown>;
  const serverAllowFieldDepositCollection = params.allowFieldDepositCollection === true;

  let serverVerifiedDigitalSettlement = false;
  if (input.paymentMode === 'verified_upi' || input.paymentMode === 'bank_transfer') {
    if (input.upiReference?.trim()) {
      const bankLine = await prisma.bankStatementLine.findFirst({
        where: {
          reference: input.upiReference.trim(),
          status: 'unmatched',
          statement: {
            bankAccount: {
              tenantId: scope.tenantId,
            },
          },
        },
        select: { id: true },
      });
      serverVerifiedDigitalSettlement = Boolean(bankLine);
    }
  }

  const resolvedAllocations: NidhiCollectionAllocationInput[] = [];
  for (const item of input.allocations) {
    if (item.targetType === 'loan') {
      const loan = await prisma.loan.findFirst({
        where: {
          id: item.targetId,
          tenantId: scope.tenantId,
          appType: scope.appType,
          branchId: scope.branchId,
          customerId: customer.id,
          status: { in: ['active', 'overdue'] },
          deletedAt: null,
        },
        select: { id: true, loanCode: true },
      });
      if (!loan) throw new Error(`NIDHI_LOAN_NOT_COLLECTIBLE_IN_SCOPE:${item.targetId}`);
      resolvedAllocations.push({
        ...item,
        targetCode: loan.loanCode,
      });
    } else {
      resolvedAllocations.push({
        ...item,
        targetCode: item.targetId,
      });
    }
  }

  return quoteCollection({
    tenantId: scope.tenantId,
    branchId: scope.branchId,
    customerId: customer.id,
    collectorId: scope.userId,
    requestId: input.requestId,
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    upiReference: input.upiReference,
    serverVerifiedDigitalSettlement,
    serverAllowFieldDepositCollection,
    isOfflineQueue: input.isOfflineQueue,
    offlineException: input.offlineException,
    allocations: resolvedAllocations,
  });
}

export function buildNidhiLoanRepaymentLedgerDraft(
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    loanId: string;
    principal: string;
    interest?: string;
  },
) {
  const components: Record<string, string> = { principal: input.principal };
  if (input.interest && input.interest !== '0.00') components.interest = input.interest;
  const plan = planNidhiPosting('loan_repaid', components);
  const intentReference = nidhiPostingIntentRef(actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    kind: 'loan_repaid',
    subjectRef: input.loanId,
    components,
  });
  return { plan, intentReference };
}

export async function postNidhiLoanRepaymentInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    decisionId: string;
    loanId: string;
    principal: string;
    interest?: string;
  },
) {
  const components: Record<string, string> = { principal: input.principal };
  if (input.interest && input.interest !== '0.00') components.interest = input.interest;
  return postNidhiSandboxEventInTx(tx, actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    kind: 'loan_repaid',
    subjectRef: input.loanId,
    components,
  });
}

export function recordCollection(
  input: NidhiCollectionQuoteInput & { allowLiveExecution?: boolean },
): {
  quote: NidhiConsolidatedReceipt;
  recorded: false;
  reason: string;
} {
  const quote = quoteCollection(input);
  if (quote.status === 'offline_exception') {
    return {
      quote,
      recorded: false,
      reason: 'NIDHI_OFFLINE_COLLECTION_EXCEPTION_QUEUED_FOR_SUPERVISOR',
    };
  }
  if (input.allowLiveExecution !== true) {
    throw new Error('NIDHI_COLLECTION_EXECUTION_DISABLED');
  }
  throw new Error('NIDHI_COLLECTION_LIVE_PERSISTENCE_PENDING_SIGN_OFF');
}
