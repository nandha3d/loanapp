import { buildCollectionIdempotencyKey } from '@/lib/collectionPolicy';
import { prepareDecimalJournal } from '@/lib/accounting/journalInput';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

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
  memberProfileId: string;
  collectorId: string;
  collectionDate: string; // YYYY-MM-DD
  paymentMode: NidhiPaymentMode;
  upiReference?: string;
  upiVerified?: boolean;
  allowFieldDepositCollection?: boolean;
  isOfflineQueue?: boolean;
  offlineException?: string;
  allocations: NidhiCollectionAllocationInput[];
}

export interface NidhiConsolidatedReceipt {
  tenantId: string;
  appType: string;
  branchId: string;
  memberProfileId: string;
  collectorId: string;
  collectionDate: string;
  paymentMode: NidhiPaymentMode;
  upiReference: string | null;
  totalAmount: string;
  cashHandoverEligibleAmount: string;
  verifiedDigitalAmount: string;
  idempotencyKey: string;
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
  if (!input.tenantId.trim() || !input.branchId.trim() || !input.memberProfileId.trim() || !input.collectorId.trim()) {
    throw new Error('NIDHI_COLLECTION_SCOPE_REQUIRED');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.collectionDate)) {
    throw new Error('NIDHI_INVALID_COLLECTION_DATE');
  }
  if (!Array.isArray(input.allocations) || input.allocations.length === 0) {
    throw new Error('NIDHI_COLLECTION_ALLOCATIONS_REQUIRED');
  }

  if (input.paymentMode === 'verified_upi' && (!input.upiReference?.trim() || input.upiVerified !== true)) {
    throw new Error('NIDHI_UNVERIFIED_UPI_PROHIBITED');
  }

  const zero = BigInt(0);
  let totalPaise = zero;
  const normalizedAllocations = input.allocations.map((item, idx) => {
    if (
      (item.targetType === 'rd_installment' || item.targetType === 'fd_installment') &&
      input.allowFieldDepositCollection !== true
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
  const cashHandoverEligibleAmount = input.paymentMode === 'cash' ? totalAmount : '0.00';
  const verifiedDigitalAmount = input.paymentMode === 'cash' ? '0.00' : totalAmount;

  const targetDigest = normalizedAllocations.map((a) => `${a.targetType}:${a.targetId}`).join('+');
  const idempotencyKey = buildCollectionIdempotencyKey({
    tenantId: input.tenantId,
    agentId: input.collectorId,
    instalmentId: `${input.memberProfileId}:${targetDigest}`,
    receivedAmount: Number(totalAmount),
    paymentMode: input.paymentMode,
    collectionDate: input.collectionDate,
  });

  const hasOfflineException = Boolean(input.isOfflineQueue && input.offlineException?.trim());

  return {
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    memberProfileId: input.memberProfileId,
    collectorId: input.collectorId,
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    upiReference: input.paymentMode === 'verified_upi' ? input.upiReference!.trim() : null,
    totalAmount,
    cashHandoverEligibleAmount,
    verifiedDigitalAmount,
    idempotencyKey,
    status: hasOfflineException ? 'offline_exception' : 'quoted',
    offlineException: hasOfflineException ? input.offlineException!.trim() : null,
    executionAllowed: false,
    allocations: normalizedAllocations,
  };
}

export function prepareNidhiCollectionJournal(input: {
  tenantId: string;
  branchId: string;
  collectionId: string;
  receiptNumber: string;
  totalAmount: string;
  debitAccountId: string; // Cash-in-hand / Collector Float / Verified UPI Clearing / Bank
  creditAccountId: string; // Loan Receivable / Deposit Control
  entryDate: Date;
  createdById: string;
}) {
  const prepared = prepareDecimalJournal([
    { accountId: input.debitAccountId, debit: input.totalAmount, credit: '0.00' },
    { accountId: input.creditAccountId, debit: '0.00', credit: input.totalAmount },
  ]);
  return {
    ...prepared,
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    sourceType: 'nidhi_unified_collection' as const,
    sourceId: input.collectionId,
    narration: `Nidhi unified collection ${input.receiptNumber}`,
    entryDate: input.entryDate,
    createdById: input.createdById,
  };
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
