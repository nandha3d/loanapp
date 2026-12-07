import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { startOfBusinessDate, startOfBusinessDayUtc } from '@/lib/businessTime';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { type NidhiPolicyActor } from '@/lib/nidhi/policyStore';
import { nidhiPostingIntentRef, postNidhiSandboxEventInTx, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { planNidhiPosting, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';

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

export function buildNidhiCashHandoverLedgerDraft(
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    agentId: string;
    amount: string;
  },
) {
  const plan = planNidhiPosting('cash_handover', { amount: input.amount });
  const intentReference = nidhiPostingIntentRef(actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    kind: 'cash_handover',
    subjectRef: input.agentId,
    components: { amount: input.amount },
  });
  return { plan, intentReference };
}

export async function postNidhiCashHandoverInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    decisionId: string;
    agentId: string;
    amount: string;
  },
) {
  return postNidhiSandboxEventInTx(tx, actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    kind: 'cash_handover',
    subjectRef: input.agentId,
    components: { amount: input.amount },
  });
}

export async function previewNidhiDayCloseFromServer(
  scope: { tenantId: string; appType: string; branchId: string },
  input: {
    businessDate: string;
    counts: Array<{ denomination: number; pieceCount: number }>;
  },
) {
  if (scope.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_INVALID_APP_SCOPE');
  }
  const day = startOfBusinessDayUtc(startOfBusinessDate(input.businessDate));
  const nextDay = new Date(day.getTime() + 86_400_000);

  const [previousClose, cashCollections, pendingHandovers, ledgerDay] = await Promise.all([
    prisma.dayClosingLog.findFirst({
      where: {
        tenantId: scope.tenantId,
        appType: scope.appType,
        branchId: scope.branchId,
        businessDate: { lt: day },
      },
      orderBy: { businessDate: 'desc' },
      select: { countedClosing: true },
    }),
    prisma.collectionEntry.aggregate({
      where: {
        tenantId: scope.tenantId,
        paymentMode: 'cash',
        submittedAt: { gte: day, lt: nextDay },
        loan: { appType: scope.appType, branchId: scope.branchId },
      },
      _sum: { receivedAmount: true },
    }),
    prisma.cashHandover.count({
      where: {
        tenantId: scope.tenantId,
        appType: scope.appType,
        branchId: scope.branchId,
        status: 'pending',
      },
    }),
    prisma.nidhiLedgerDay.findUnique({
      where: {
        tenantId_appType_branchId_businessDate: {
          tenantId: scope.tenantId,
          appType: scope.appType,
          branchId: scope.branchId,
          businessDate: day,
        },
      },
      select: { held: true },
    }),
  ]);

  const summary = computeDayCloseSummary({
    openingCash: previousClose?.countedClosing.toFixed(2) ?? '0.00',
    cashReceipts: cashCollections._sum?.receivedAmount?.toFixed(2) ?? '0.00',
    agentHandoverIn: '0.00',
    cashDisbursals: '0.00',
    vaultReturnOut: '0.00',
    counts: input.counts,
    pendingHandoverCount: pendingHandovers,
  });

  return {
    ...summary,
    businessDate: input.businessDate,
    ledgerDayHeld: Boolean(ledgerDay?.held),
    // Existing branch records do not constitute a complete teller drawer book.
    nextBusinessDayStatus: 'EXCEPTION_REVIEW' as const,
    blockers: [...summary.blockers, 'TELLER_SUBLEDGER_EVIDENCE_REQUIRED', ...(ledgerDay?.held ? ['LEDGER_DAY_HELD'] : [])],
  };
}

export async function openNidhiTellerSessionInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  input: { businessDate: string; tellerUserId?: string; openingBalance?: string },
) {
  const { tenantId, appType, branchId, userId } = actor;
  if (appType !== NIDHI_APP_TYPE || !branchId) throw new Error('NIDHI_INVALID_TELLER_SCOPE');
  const day = sandboxLedgerBusinessDay(input.businessDate);
  const tellerUserId = input.tellerUserId ?? userId;

  const tellerUser = await tx.user.findFirst({
    where: {
      id: tellerUserId,
      tenantId,
      appType,
      status: 'active',
      deletedAt: null,
      OR: [{ branchId }, { role: 'superadmin' }],
    },
    select: { id: true },
  });
  if (!tellerUser) throw new Error('NIDHI_TELLER_NOT_AUTHORIZED');

  const existing = await tx.nidhiTellerSession.findUnique({
    where: { tenantId_appType_branchId_businessDate: { tenantId, appType, branchId, businessDate: day } },
  });
  if (existing) {
    if (existing.status !== 'OPEN') throw new Error('NIDHI_BUSINESS_DAY_ALREADY_CLOSED');
    return existing;
  }

  let cashAccount = await tx.branchCashAccount.findFirst({
    where: { tenantId, appType, branchId },
  });
  if (!cashAccount) {
    cashAccount = await tx.branchCashAccount.create({
      data: { tenantId, appType, branchId, balance: input.openingBalance ?? '0.00' },
    });
  }
  const opening = input.openingBalance ?? cashAccount.balance.toFixed(2);
  return tx.nidhiTellerSession.create({
    data: {
      tenantId,
      appType,
      branchId,
      businessDate: day,
      tellerUserId,
      branchCashAccountId: cashAccount.id,
      openingBalance: opening,
      derivedExpectedClosing: opening,
      status: 'OPEN',
      openedById: userId,
    },
  });
}

export async function requireOpenTellerSessionInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  businessDate: string,
) {
  const { tenantId, appType, branchId, userId } = actor;
  if (appType !== NIDHI_APP_TYPE || !branchId) throw new Error('NIDHI_INVALID_TELLER_SCOPE');
  const day = sandboxLedgerBusinessDay(businessDate);
  const periodKey = businessDate.slice(0, 7);

  const periods = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM accounting_periods
    WHERE tenant_id = ${tenantId} AND app_type = ${appType} AND period_key = ${periodKey}
      AND period_from <= ${day} AND period_to >= ${day} FOR UPDATE`;
  if (periods[0]?.status !== 'open') throw new Error('NIDHI_LEDGER_PERIOD_CLOSED');

  const ledgerDay = await tx.nidhiLedgerDay.findUnique({
    where: { tenantId_appType_branchId_businessDate: { tenantId, appType, branchId, businessDate: day } },
    select: { held: true },
  });
  if (ledgerDay?.held) throw new Error('NIDHI_LEDGER_RECONCILIATION_HOLD');

  const closedLog = await tx.dayClosingLog.findFirst({
    where: { tenantId, appType, branchId, businessDate: day },
    select: { id: true },
  });
  if (closedLog) throw new Error('NIDHI_BUSINESS_DAY_ALREADY_CLOSED');

  const session = await tx.nidhiTellerSession.findUnique({
    where: { tenantId_appType_branchId_businessDate: { tenantId, appType, branchId, businessDate: day } },
  });
  if (!session || session.status !== 'OPEN') throw new Error('NIDHI_TELLER_SESSION_NOT_OPEN');
  if (session.tellerUserId !== userId && actor.role !== 'superadmin') {
    throw new Error('NIDHI_TELLER_NOT_AUTHORIZED');
  }
  await tx.$queryRaw`SELECT id FROM nidhi_teller_sessions WHERE id = ${session.id} FOR UPDATE`;

  const cashAccount = await tx.branchCashAccount.findFirst({
    where: { id: session.branchCashAccountId, tenantId, appType, branchId },
    select: { id: true, balance: true },
  });
  if (!cashAccount) throw new Error('NIDHI_TELLER_SESSION_NOT_OPEN');
  await tx.$queryRaw`SELECT id FROM branch_cash_accounts WHERE id = ${cashAccount.id} FOR UPDATE`;

  return { businessDay: day, session, cashAccount };
}

export async function recordNidhiTellerMovementInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  input: {
    businessDate: string;
    eventId: string;
    direction: 'IN' | 'OUT';
    amount: string;
  },
) {
  const { businessDay, session, cashAccount } = await requireOpenTellerSessionInTx(tx, actor, input.businessDate);
  const amountPaise = parsePaise(input.amount, 'amount');
  if (amountPaise <= BigInt(0)) throw new Error('NIDHI_TELLER_MOVEMENT_MUST_BE_POSITIVE');

  const existingMovement = await tx.nidhiTellerMovement.findUnique({
    where: { tenantId_appType_eventId: { tenantId: actor.tenantId, appType: actor.appType, eventId: input.eventId } },
  });
  if (existingMovement) {
    if (
      existingMovement.branchId !== actor.branchId ||
      existingMovement.direction !== input.direction ||
      !existingMovement.amount.eq(formatPaise(amountPaise))
    ) {
      throw new Error('NIDHI_DUPLICATE_TELLER_MOVEMENT_CONFLICT');
    }
    return { cashAccount, eventId: input.eventId, balance: cashAccount.balance.toFixed(2), replayed: true };
  }

  const event = await tx.nidhiFinancialEvent.findFirst({
    where: {
      id: input.eventId,
      tenantId: actor.tenantId,
      appType: actor.appType,
      branchId: actor.branchId,
      businessDate: businessDay,
    },
    select: { id: true, reversal: { select: { id: true } } },
  });
  if (!event || event.reversal) throw new Error('NIDHI_TELLER_EVENT_REQUIRED');

  const currentPaise = parsePaise(cashAccount.balance.toFixed(2), 'balance');
  const nextPaise = input.direction === 'IN' ? currentPaise + amountPaise : currentPaise - amountPaise;
  if (nextPaise < BigInt(0)) throw new Error('NIDHI_INSUFFICIENT_DRAWER_CASH');

  const balanceBefore = formatPaise(currentPaise);
  const balanceAfter = formatPaise(nextPaise);
  await tx.nidhiTellerMovement.create({
    data: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      branchId: actor.branchId,
      tellerSessionId: session.id,
      businessDate: businessDay,
      eventId: event.id,
      direction: input.direction,
      amount: formatPaise(amountPaise),
      balanceBefore,
      balanceAfter,
      actorId: actor.userId,
    },
  });

  const updated = await tx.branchCashAccount.update({
    where: { id: cashAccount.id },
    data: { balance: balanceAfter },
  });
  await tx.nidhiTellerSession.update({
    where: { id: session.id },
    data: {
      derivedReceiptsIn: input.direction === 'IN' ? { increment: formatPaise(amountPaise) } : undefined,
      derivedDisbursalsOut: input.direction === 'OUT' ? { increment: formatPaise(amountPaise) } : undefined,
      derivedExpectedClosing: balanceAfter,
      receiptCount: input.direction === 'IN' ? { increment: 1 } : undefined,
    },
  });
  return { cashAccount: updated, eventId: event.id, balance: balanceAfter, replayed: false };
}
