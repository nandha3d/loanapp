import crypto from 'node:crypto';

export const BULK_OUTCOME_CODES = ['full', 'part', 'nil', 'absent', 'skip'] as const;
export type BulkOutcomeCode = (typeof BULK_OUTCOME_CODES)[number];

export interface ModeAmountInput {
  mode: string;
  amount: number;
}

export interface ModeShareRow {
  mode: string;
  amount: number;
  sharePct: number | null; // null when total === 0 (explicit N/A zero-state)
}

/**
 * Pure server-side payment-mode breakdown using deterministic largest-remainder
 * rounding so non-zero percentage shares sum STRICTLY to 100.00% (ILP-REQ-007).
 * Zero-collection periods return `sharePct: null` (render as N/A, never NaN/00).
 */
export function computePaymentModeShares(inputs: ModeAmountInput[]): {
  totalAmount: number;
  rows: ModeShareRow[];
} {
  const byMode = new Map<string, number>();
  for (const item of inputs) {
    const mode = String(item.mode || 'cash').trim().toLowerCase();
    const amt = Number.isFinite(item.amount) ? Math.max(0, Math.round(item.amount * 100) / 100) : 0;
    byMode.set(mode, Math.round(((byMode.get(mode) || 0) + amt) * 100) / 100);
  }

  const entries = Array.from(byMode.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const totalCents = entries.reduce((sum, [, amt]) => sum + Math.round(amt * 100), 0);
  const totalAmount = totalCents / 100;

  if (totalCents === 0) {
    return {
      totalAmount: 0,
      rows: entries.map(([mode, amount]) => ({ mode, amount, sharePct: null })),
    };
  }

  // Largest-remainder in basis points (10000 bps = 100.00%)
  const raw = entries.map(([mode, amount], idx) => {
    const exactBps = (Math.round(amount * 100) * 10000) / totalCents;
    const floorBps = Math.floor(exactBps);
    return { idx, mode, amount, floorBps, frac: exactBps - floorBps };
  });

  let remainder = 10000 - raw.reduce((s, r) => s + r.floorBps, 0);
  const order = [...raw].sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  for (const item of order) {
    if (remainder <= 0) break;
    raw[item.idx].floorBps += 1;
    remainder -= 1;
  }

  return {
    totalAmount,
    rows: raw.map((r) => ({
      mode: r.mode,
      amount: r.amount,
      sharePct: r.floorBps / 100,
    })),
  };
}

export interface OwnerDailySummaryPayload {
  date: string;
  tenantName: string;
  branchName: string;
  appType: string;
  totalCollected: number;
  receiptCount: number;
  modeBreakdown: ModeShareRow[];
  pendingApprovalsCount: number;
  nilCount: number;
  absentCount: number;
  skipCount: number;
  snapshotHash: string;
  whatsappText: string;
}

/**
 * Pure non-PII daily owner summary builder (ILP-REQ-014).
 * Zero borrower names, phones, Aadhaar, or PAN are included.
 */
export function buildOwnerDailySummary(input: {
  date: string;
  tenantName: string;
  branchName: string;
  appType: string;
  entries: ModeAmountInput[];
  pendingApprovalsCount?: number;
  nilCount?: number;
  absentCount?: number;
  skipCount?: number;
}): OwnerDailySummaryPayload {
  const { totalAmount, rows } = computePaymentModeShares(input.entries);
  const pendingApprovalsCount = Math.max(0, Math.floor(input.pendingApprovalsCount ?? 0));
  const nilCount = Math.max(0, Math.floor(input.nilCount ?? 0));
  const absentCount = Math.max(0, Math.floor(input.absentCount ?? 0));
  const skipCount = Math.max(0, Math.floor(input.skipCount ?? 0));

  const canonical = JSON.stringify({
    date: input.date,
    branchName: input.branchName,
    appType: input.appType,
    totalCollected: totalAmount,
    receiptCount: input.entries.length,
    modeBreakdown: rows,
    pendingApprovalsCount,
    nilCount,
    absentCount,
    skipCount,
  });
  const snapshotHash = crypto.createHash('sha256').update(canonical).digest('hex');

  const modeLines = rows.length > 0
    ? rows.map((r) => `• ${r.mode.toUpperCase()}: ₹${r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${r.sharePct === null ? 'N/A' : `${r.sharePct.toFixed(2)}%`})`).join('\n')
    : '• No collections recorded (₹0.00 · N/A)';

  const whatsappText = [
    `*${input.tenantName} — Daily Collection Summary*`,
    `Date: ${input.date} | Branch: ${input.branchName}`,
    `Total Collected: ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${input.entries.length} receipts)`,
    '',
    '*Mode Breakdown:*',
    modeLines,
    '',
    `Outcomes: Nil ${nilCount} | Absent ${absentCount} | Skip ${skipCount}`,
    `Pending Approvals: ${pendingApprovalsCount}`,
    `Ref Hash: ${snapshotHash.slice(0, 12)}`,
  ].join('\n');

  return {
    date: input.date,
    tenantName: input.tenantName,
    branchName: input.branchName,
    appType: input.appType,
    totalCollected: totalAmount,
    receiptCount: input.entries.length,
    modeBreakdown: rows,
    pendingApprovalsCount,
    nilCount,
    absentCount,
    skipCount,
    snapshotHash,
    whatsappText,
  };
}
