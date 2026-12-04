import { prepareDecimalJournal } from '@/lib/accounting/journalInput';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

export type NidhiBusinessDayStatus = 'OPEN' | 'CLOSING' | 'EXCEPTION_REVIEW' | 'CLOSED';
export type NidhiChequeStatus = 'RECEIVED' | 'PRESENTED' | 'CLEARED' | 'RETURNED';

export const ALLOWED_INR_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

function parsePaise(value: string, field: string): bigint {
  const trimmed = value.trim();
  if (!/^-?(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/.test(trimmed)) {
    throw new Error(`NIDHI_INVALID_AMOUNT:${field}`);
  }
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ''] = unsigned.split('.');
  const paise = BigInt(whole) * BigInt(100) + BigInt(frac.padEnd(2, '0'));
  return negative ? -paise : paise;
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

export function assertBusinessDayAcceptsPosting(input: {
  status: NidhiBusinessDayStatus;
  businessDate: string; // YYYY-MM-DD
  postingDate: string; // YYYY-MM-DD
}) {
  if (input.status !== 'OPEN') {
    throw new Error(`NIDHI_BUSINESS_DAY_NOT_OPEN:${input.status}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.businessDate) || !/^\d{4}-\d{2}-\d{2}$/.test(input.postingDate)) {
    throw new Error('NIDHI_INVALID_BUSINESS_DATE');
  }
  if (input.postingDate < input.businessDate) {
    throw new Error('NIDHI_BACKDATED_POSTING_PROHIBITED');
  }
  if (input.postingDate > input.businessDate) {
    throw new Error('NIDHI_FUTURE_POSTING_PROHIBITED');
  }
}

const VALID_DAY_TRANSITIONS: Record<NidhiBusinessDayStatus, NidhiBusinessDayStatus[]> = {
  OPEN: ['CLOSING'],
  CLOSING: ['EXCEPTION_REVIEW', 'CLOSED'],
  EXCEPTION_REVIEW: ['CLOSED'],
  CLOSED: [],
};

export function transitionBusinessDayStatus(
  current: NidhiBusinessDayStatus,
  next: NidhiBusinessDayStatus,
): NidhiBusinessDayStatus {
  if (!VALID_DAY_TRANSITIONS[current].includes(next)) {
    throw new Error(`NIDHI_INVALID_BUSINESS_DAY_TRANSITION:${current}->${next}`);
  }
  return next;
}

export function countCashDenominations(
  counts: Array<{ denomination: number; pieceCount: number }>,
): {
  totalAmount: string;
  totalPaise: bigint;
  breakdown: Array<{ denomination: number; pieceCount: number; lineTotal: string }>;
} {
  if (!Array.isArray(counts) || counts.length === 0) {
    throw new Error('NIDHI_CASH_COUNT_REQUIRED');
  }
  let totalPaise = BigInt(0);
  const seen = new Set<number>();
  const breakdown = counts.map((entry) => {
    if (!ALLOWED_INR_DENOMINATIONS.includes(entry.denomination as (typeof ALLOWED_INR_DENOMINATIONS)[number])) {
      throw new Error(`NIDHI_INVALID_DENOMINATION:${entry.denomination}`);
    }
    if (!Number.isInteger(entry.pieceCount) || entry.pieceCount < 0) {
      throw new Error(`NIDHI_INVALID_PIECE_COUNT:${entry.denomination}`);
    }
    if (seen.has(entry.denomination)) {
      throw new Error(`NIDHI_DUPLICATE_DENOMINATION:${entry.denomination}`);
    }
    seen.add(entry.denomination);
    const linePaise = BigInt(entry.denomination) * BigInt(entry.pieceCount) * BigInt(100);
    totalPaise += linePaise;
    return {
      denomination: entry.denomination,
      pieceCount: entry.pieceCount,
      lineTotal: formatPaise(linePaise),
    };
  });

  return {
    totalAmount: formatPaise(totalPaise),
    totalPaise,
    breakdown,
  };
}

export function computeDayCloseSummary(input: {
  openingCash: string;
  cashReceipts: string;
  agentHandoverIn: string;
  cashDisbursals: string;
  vaultReturnOut: string;
  counts: Array<{ denomination: number; pieceCount: number }>;
  unverifiedUpiCount?: number;
  pendingHandoverCount?: number;
  offlineExceptionCount?: number;
}) {
  const opening = parsePaise(input.openingCash, 'openingCash');
  const receipts = parsePaise(input.cashReceipts, 'cashReceipts');
  const handovers = parsePaise(input.agentHandoverIn, 'agentHandoverIn');
  const disbursals = parsePaise(input.cashDisbursals, 'cashDisbursals');
  const vaultReturn = parsePaise(input.vaultReturnOut, 'vaultReturnOut');

  const expectedPaise = opening + receipts + handovers - disbursals - vaultReturn;
  const counted = countCashDenominations(input.counts);
  const variancePaise = counted.totalPaise - expectedPaise;

  const zero = BigInt(0);
  const blockers: string[] = [];
  if (variancePaise !== zero) blockers.push('CASH_VARIANCE');
  if ((input.unverifiedUpiCount ?? 0) > 0) blockers.push('UNVERIFIED_UPI_PENDING');
  if ((input.pendingHandoverCount ?? 0) > 0) blockers.push('AGENT_HANDOVER_PENDING');
  if ((input.offlineExceptionCount ?? 0) > 0) blockers.push('OFFLINE_EXCEPTION_PENDING');

  return {
    expectedClosing: formatPaise(expectedPaise),
    countedClosing: counted.totalAmount,
    variance: formatPaise(variancePaise),
    varianceType: variancePaise === zero ? 'BALANCED' : variancePaise > zero ? 'OVERAGE' : 'SHORTAGE',
    nextBusinessDayStatus: (blockers.length > 0 ? 'EXCEPTION_REVIEW' : 'CLOSED') as NidhiBusinessDayStatus,
    blockers,
    breakdown: counted.breakdown,
    executionAllowed: false as const,
  };
}

const VALID_CHEQUE_TRANSITIONS: Record<NidhiChequeStatus, NidhiChequeStatus[]> = {
  RECEIVED: ['PRESENTED'],
  PRESENTED: ['CLEARED', 'RETURNED'],
  CLEARED: [],
  RETURNED: [],
};

export function transitionChequeStatus(
  current: NidhiChequeStatus,
  next: NidhiChequeStatus,
  returnReason?: string,
): NidhiChequeStatus {
  if (!VALID_CHEQUE_TRANSITIONS[current].includes(next)) {
    throw new Error(`NIDHI_INVALID_CHEQUE_TRANSITION:${current}->${next}`);
  }
  if (next === 'RETURNED' && !returnReason?.trim()) {
    throw new Error('NIDHI_CHEQUE_RETURN_REASON_REQUIRED');
  }
  return next;
}

export function prepareNidhiChequeClearanceJournal(input: {
  tenantId: string;
  branchId: string;
  chequeId: string;
  chequeNumber: string;
  amount: string;
  bankAccountId: string;
  chequeClearingAccountId: string;
  entryDate: Date;
  createdById: string;
}) {
  const prepared = prepareDecimalJournal([
    { accountId: input.bankAccountId, debit: input.amount, credit: '0.00' },
    { accountId: input.chequeClearingAccountId, debit: '0.00', credit: input.amount },
  ]);
  return {
    ...prepared,
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    sourceType: 'nidhi_cheque_clearance' as const,
    sourceId: input.chequeId,
    narration: `Nidhi cheque clearance ${input.chequeNumber}`,
    entryDate: input.entryDate,
    createdById: input.createdById,
  };
}
