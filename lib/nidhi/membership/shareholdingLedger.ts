/**
 * Pure server-side shareholding ledger builder for Member 360.
 * Zero Prisma / Next.js imports so unit tests run without a DB (TEST-2).
 * Every total and running balance is computed with Decimal precision (STABLE-8).
 */
import { Prisma } from '@prisma/client';

const Dec = Prisma.Decimal;

export type ShareLedgerEventType =
  | 'ALLOTMENT'
  | 'BONUS'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'DIVIDEND'
  | 'ADJUSTMENT';

export interface ShareAllotmentInput {
  id: string;
  certificateNo: string;
  serialNumber?: string | null;
  distinctiveFrom: number;
  distinctiveTo: number;
  shareCount: number;
  nominalValue: string;
  paidAmount: string;
  allotmentDate: string; // YYYY-MM-DD
  eventId?: string;
}

export interface ShareTransferInput {
  id: string;
  direction: 'IN' | 'OUT';
  date: string; // YYYY-MM-DD
  shares: number;
  nominalValue?: string | null;
  reason: string;
  requestKey: string;
  counterpartyName?: string | null;
  counterpartyMemberNo?: string | null;
}

export interface ShareExtraTxnInput {
  id: string;
  eventId: string;
  txnType: string;
  shareCount: number;
  amount: string;
  businessDate: string; // YYYY-MM-DD
  sourceRef: string;
}

export interface ShareDividendInput {
  id: string;
  fyCode: string;
  resolutionRef: string;
  recordDate: string; // YYYY-MM-DD
  dividendRatePct: string;
  faceValue: string;
  shares: number;
  grossAmount: string;
  taxAmount?: string | null;
  netAmount?: string | null;
  payoutStatus?: string | null;
}

export interface PendingShareAppInput {
  id: string;
  shareClass: string;
  shareCount: number;
  nominalValue: string;
  totalAmount: string;
  createdAt: string; // YYYY-MM-DD
}

export interface ShareLedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  eventType: ShareLedgerEventType;
  reference: string;
  distinctiveRange: string | null;
  description: string | null;
  shareDelta: number; // +N, -N, or 0 for dividends
  unitValue: string | null; // Face value per share OR dividend %
  unitKind: 'PER_SHARE' | 'RATE_PCT' | null;
  amount: string; // Gross or signed share value impact
  taxAmount: string | null; // For dividends
  netAmount: string | null; // For dividends
  status: string;
  runningShares: number;
  runningShareValue: string;
}

export interface ShareholdingLedgerSummary {
  totalAllottedShares: number;
  totalAllottedValue: string;
  totalBonusShares: number;
  totalBonusValue: string;
  totalTransferInShares: number;
  totalTransferOutShares: number;
  totalTransferNetValue: string;
  totalAdjustmentShares: number;
  totalAdjustmentValue: string;
  currentShares: number;
  currentShareValue: string;
  averageFaceValue: string;
  totalDividendGross: string;
  totalDividendTax: string;
  totalDividendNet: string;
  combinedTotalValue: string; // currentShareValue + totalDividendNet
  pendingShares: number;
  pendingShareValue: string;
  dividendCount: number;
}

export interface ShareholdingLedger {
  entries: ShareLedgerEntry[];
  summary: ShareholdingLedgerSummary;
}

const EVENT_SORT_ORDER: Record<ShareLedgerEventType, number> = {
  ALLOTMENT: 1,
  BONUS: 2,
  TRANSFER_IN: 3,
  ADJUSTMENT: 4,
  TRANSFER_OUT: 5,
  DIVIDEND: 6,
};

function toDec(value: string | number | null | undefined): Prisma.Decimal {
  if (value == null || value === '') return new Dec(0);
  try {
    return new Dec(value);
  } catch {
    return new Dec(0);
  }
}

export function buildMemberShareholdingLedger(input: {
  allotments: ShareAllotmentInput[];
  transfers: ShareTransferInput[];
  extraTransactions?: ShareExtraTxnInput[];
  dividends: ShareDividendInput[];
  pendingApplications?: PendingShareAppInput[];
}): ShareholdingLedger {
  const allotmentEventIds = new Set(
    input.allotments.map((a) => a.eventId).filter((id): id is string => Boolean(id)),
  );

  // Fallback nominal value from allotments for transfers (which do not store price per row).
  const fallbackNominal = input.allotments.length > 0
    ? toDec(input.allotments[input.allotments.length - 1].nominalValue)
    : new Dec(0);

  type RawEvent = Omit<ShareLedgerEntry, 'runningShares' | 'runningShareValue'> & {
    sortOrder: number;
    shareValueDelta: Prisma.Decimal;
  };

  const raw: RawEvent[] = [];

  for (const a of input.allotments) {
    const paid = toDec(a.paidAmount);
    const reference = a.serialNumber?.trim() || `CERT-${a.certificateNo}`;
    const distinctiveRange = a.distinctiveFrom > 0 && a.distinctiveTo >= a.distinctiveFrom
      ? `${a.distinctiveFrom}–${a.distinctiveTo}`
      : a.certificateNo || null;

    raw.push({
      id: `allot-${a.id}`,
      date: a.allotmentDate,
      eventType: 'ALLOTMENT',
      reference,
      distinctiveRange,
      description: null,
      shareDelta: a.shareCount,
      unitValue: toDec(a.nominalValue).toFixed(2),
      unitKind: 'PER_SHARE',
      amount: paid.toFixed(2),
      taxAmount: null,
      netAmount: null,
      status: 'ALLOTTED',
      sortOrder: EVENT_SORT_ORDER.ALLOTMENT,
      shareValueDelta: paid,
    });
  }

  for (const t of input.transfers) {
    const unit = t.nominalValue != null ? toDec(t.nominalValue) : fallbackNominal;
    const value = unit.mul(t.shares);
    const isOut = t.direction === 'OUT';
    const cpParts = [t.counterpartyName?.trim(), t.counterpartyMemberNo?.trim() ? `(${t.counterpartyMemberNo.trim()})` : null]
      .filter(Boolean);
    const description = [cpParts.join(' '), t.reason?.trim()].filter(Boolean).join(' · ') || null;

    raw.push({
      id: `tr-${t.direction.toLowerCase()}-${t.id}`,
      date: t.date,
      eventType: isOut ? 'TRANSFER_OUT' : 'TRANSFER_IN',
      reference: t.requestKey,
      distinctiveRange: null,
      description,
      shareDelta: isOut ? -t.shares : t.shares,
      unitValue: unit.gt(0) ? unit.toFixed(2) : null,
      unitKind: unit.gt(0) ? 'PER_SHARE' : null,
      amount: (isOut ? value.neg() : value).toFixed(2),
      taxAmount: null,
      netAmount: null,
      status: 'EXECUTED',
      sortOrder: isOut ? EVENT_SORT_ORDER.TRANSFER_OUT : EVENT_SORT_ORDER.TRANSFER_IN,
      shareValueDelta: isOut ? value.neg() : value,
    });
  }

  for (const tx of input.extraTransactions ?? []) {
    if (allotmentEventIds.has(tx.eventId)) continue;
    const isBonus = /bonus/i.test(tx.txnType);
    // Avoid duplicating share transfers already surfaced from NidhiShareTransfer.
    if (/transfer/i.test(tx.txnType)) continue;
    const amt = toDec(tx.amount);
    const unit = tx.shareCount !== 0 ? amt.abs().div(Math.abs(tx.shareCount)) : null;

    raw.push({
      id: `tx-${tx.id}`,
      date: tx.businessDate,
      eventType: isBonus ? 'BONUS' : 'ADJUSTMENT',
      reference: tx.sourceRef,
      distinctiveRange: null,
      description: tx.txnType.replace(/_/g, ' '),
      shareDelta: tx.shareCount,
      unitValue: unit ? unit.toFixed(2) : null,
      unitKind: unit ? 'PER_SHARE' : null,
      amount: amt.toFixed(2),
      taxAmount: null,
      netAmount: null,
      status: 'POSTED',
      sortOrder: isBonus ? EVENT_SORT_ORDER.BONUS : EVENT_SORT_ORDER.ADJUSTMENT,
      shareValueDelta: amt,
    });
  }

  for (const d of input.dividends) {
    const gross = toDec(d.grossAmount);
    const tax = d.taxAmount != null ? toDec(d.taxAmount) : new Dec(0);
    const net = d.netAmount != null ? toDec(d.netAmount) : gross.minus(tax);

    raw.push({
      id: `div-${d.id}`,
      date: d.recordDate,
      eventType: 'DIVIDEND',
      reference: d.resolutionRef,
      distinctiveRange: null,
      description: `FY ${d.fyCode} · ${d.shares} shares`,
      shareDelta: 0,
      unitValue: toDec(d.dividendRatePct).toFixed(2),
      unitKind: 'RATE_PCT',
      amount: gross.toFixed(2),
      taxAmount: tax.toFixed(2),
      netAmount: net.toFixed(2),
      status: d.payoutStatus ?? 'DECLARED',
      sortOrder: EVENT_SORT_ORDER.DIVIDEND,
      shareValueDelta: new Dec(0),
    });
  }

  raw.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id.localeCompare(b.id);
  });

  let runningShares = 0;
  let runningShareValue = new Dec(0);

  let totalAllottedShares = 0;
  let totalAllottedValue = new Dec(0);
  let totalBonusShares = 0;
  let totalBonusValue = new Dec(0);
  let totalTransferInShares = 0;
  let totalTransferOutShares = 0;
  let totalTransferNetValue = new Dec(0);
  let totalAdjustmentShares = 0;
  let totalAdjustmentValue = new Dec(0);
  let totalDividendGross = new Dec(0);
  let totalDividendTax = new Dec(0);
  let totalDividendNet = new Dec(0);
  let dividendCount = 0;

  const entries: ShareLedgerEntry[] = raw.map((ev) => {
    runningShares += ev.shareDelta;
    runningShareValue = runningShareValue.plus(ev.shareValueDelta);

    switch (ev.eventType) {
      case 'ALLOTMENT':
        totalAllottedShares += ev.shareDelta;
        totalAllottedValue = totalAllottedValue.plus(ev.shareValueDelta);
        break;
      case 'BONUS':
        totalBonusShares += ev.shareDelta;
        totalBonusValue = totalBonusValue.plus(ev.shareValueDelta);
        break;
      case 'TRANSFER_IN':
        totalTransferInShares += ev.shareDelta;
        totalTransferNetValue = totalTransferNetValue.plus(ev.shareValueDelta);
        break;
      case 'TRANSFER_OUT':
        totalTransferOutShares += Math.abs(ev.shareDelta);
        totalTransferNetValue = totalTransferNetValue.plus(ev.shareValueDelta);
        break;
      case 'ADJUSTMENT':
        totalAdjustmentShares += ev.shareDelta;
        totalAdjustmentValue = totalAdjustmentValue.plus(ev.shareValueDelta);
        break;
      case 'DIVIDEND':
        dividendCount += 1;
        totalDividendGross = totalDividendGross.plus(toDec(ev.amount));
        totalDividendTax = totalDividendTax.plus(toDec(ev.taxAmount));
        totalDividendNet = totalDividendNet.plus(toDec(ev.netAmount));
        break;
    }

    return {
      id: ev.id,
      date: ev.date,
      eventType: ev.eventType,
      reference: ev.reference,
      distinctiveRange: ev.distinctiveRange,
      description: ev.description,
      shareDelta: ev.shareDelta,
      unitValue: ev.unitValue,
      unitKind: ev.unitKind,
      amount: ev.amount,
      taxAmount: ev.taxAmount,
      netAmount: ev.netAmount,
      status: ev.status,
      runningShares,
      runningShareValue: runningShareValue.toFixed(2),
    };
  });

  const pendingApps = input.pendingApplications ?? [];
  const pendingShares = pendingApps.reduce((acc, a) => acc + a.shareCount, 0);
  const pendingShareValue = pendingApps.reduce((acc, a) => acc.plus(toDec(a.totalAmount)), new Dec(0));

  const averageFaceValue = runningShares > 0
    ? runningShareValue.div(runningShares).toDecimalPlaces(2, Dec.ROUND_HALF_UP)
    : new Dec(0);

  const combinedTotalValue = runningShareValue.plus(totalDividendNet);

  return {
    entries,
    summary: {
      totalAllottedShares,
      totalAllottedValue: totalAllottedValue.toFixed(2),
      totalBonusShares,
      totalBonusValue: totalBonusValue.toFixed(2),
      totalTransferInShares,
      totalTransferOutShares,
      totalTransferNetValue: totalTransferNetValue.toFixed(2),
      totalAdjustmentShares,
      totalAdjustmentValue: totalAdjustmentValue.toFixed(2),
      currentShares: runningShares,
      currentShareValue: runningShareValue.toFixed(2),
      averageFaceValue: averageFaceValue.toFixed(2),
      totalDividendGross: totalDividendGross.toFixed(2),
      totalDividendTax: totalDividendTax.toFixed(2),
      totalDividendNet: totalDividendNet.toFixed(2),
      combinedTotalValue: combinedTotalValue.toFixed(2),
      pendingShares,
      pendingShareValue: pendingShareValue.toFixed(2),
      dividendCount,
    },
  };
}
