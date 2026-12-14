import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { calculateDepositPreview } from './calculation';
import { DepositDecimal, type NidhiDepositTerms } from './terms';

type Actor = NidhiPolicyActor;

export const ANONYMIZED_RD_CHART_COLUMNS = [
  { tenureMonths: 12, annualRate: '9.000000', label: '1 Year — 9% p.a.' },
  { tenureMonths: 24, annualRate: '10.000000', label: '2 Years — 10% p.a.' },
  { tenureMonths: 36, annualRate: '11.000000', label: '3 Years — 11% p.a.' },
] as const;

// Anonymized 13-row × 3-term (39-cell) maturity table from source RECURRING!C18:F32 (no PII)
export const ANONYMIZED_RD_CHART_ROWS = [
  { rowIndex: 1, monthlyAmount: '100.00', values: { 12: '1260.00', 24: '2664.00', 36: '4274.00' }, sourceRow: 'RECURRING!C20:F20' },
  { rowIndex: 2, monthlyAmount: '200.00', values: { 12: '2520.00', 24: '5328.00', 36: '8548.00' }, sourceRow: 'RECURRING!C21:F21' },
  { rowIndex: 3, monthlyAmount: '300.00', values: { 12: '3780.00', 24: '7992.00', 36: '12822.00' }, sourceRow: 'RECURRING!C22:F22' },
  { rowIndex: 4, monthlyAmount: '400.00', values: { 12: '5040.00', 24: '10656.00', 36: '17096.00' }, sourceRow: 'RECURRING!C23:F23' },
  { rowIndex: 5, monthlyAmount: '500.00', values: { 12: '6300.00', 24: '13320.00', 36: '21370.00' }, sourceRow: 'RECURRING!C24:F24' },
  { rowIndex: 6, monthlyAmount: '1000.00', values: { 12: '12600.00', 24: '26640.00', 36: '42740.00' }, sourceRow: 'RECURRING!C25:F25' },
  { rowIndex: 7, monthlyAmount: '1500.00', values: { 12: '18900.00', 24: '39960.00', 36: '64110.00' }, sourceRow: 'RECURRING!C26:F26' },
  { rowIndex: 8, monthlyAmount: '2000.00', values: { 12: '25200.00', 24: '53280.00', 36: '85480.00' }, sourceRow: 'RECURRING!C27:F27' },
  { rowIndex: 9, monthlyAmount: '3000.00', values: { 12: '37800.00', 24: '79920.00', 36: '128220.00' }, sourceRow: 'RECURRING!C28:F28' },
  { rowIndex: 10, monthlyAmount: '5000.00', values: { 12: '63000.00', 24: '133200.00', 36: '213700.00' }, sourceRow: 'RECURRING!C29:F29' },
  { rowIndex: 11, monthlyAmount: '10000.00', values: { 12: '126000.00', 24: '266400.00', 36: '427400.00' }, sourceRow: 'RECURRING!C30:F30' },
  { rowIndex: 12, monthlyAmount: '15000.00', values: { 12: '189000.00', 24: '399600.00', 36: '641100.00' }, sourceRow: 'RECURRING!C31:F31' },
  { rowIndex: 13, monthlyAmount: '20000.00', values: { 12: '252000.00', 24: '532800.00', 36: '854800.00' }, sourceRow: 'RECURRING!C32:F32' },
] as const;

export function parseIndianCurrencyCell(raw: string | number): string {
  const s = String(raw ?? '')
    .trim()
    .replace(/[₹,\s]/g, '')
    .replace(/\/-$/, '');
  if (!s || !/^\d+(?:\.\d{1,2})?$/.test(s)) {
    throw new Error(`NIDHI_CHART_INVALID_AMOUNT:${raw}`);
  }
  return new DepositDecimal(s).toFixed(2);
}

export function parseRateCell(raw: string | number): string {
  const s = String(raw ?? '').trim().replace(/%$/, '').replace(/\s+/g, '');
  if (!s || !/^\d+(?:\.\d{1,6})?$/.test(s)) {
    throw new Error(`NIDHI_CHART_INVALID_RATE:${raw}`);
  }
  const num = new DepositDecimal(s);
  // Excel stores percentages as decimal fractions (e.g. 0.09 -> 9.000000%, 0.1025 -> 10.250000%)
  const normalized = !String(raw).includes('%') && num.gt(0) && num.lt(1) ? num.times(100) : num;
  return normalized.toFixed(6);
}

export type ChartReconciliationCell = {
  rowIndex: number;
  sourceCell: string;
  monthlyAmount: string;
  tenureMonths: number;
  annualRate: string;
  chartMaturityAmount: string;
  engineMaturityAmount: string;
  varianceAmount: string;
  status: 'MATCHED' | 'VARIANCE_REVIEW_REQUIRED' | 'EXCEPTION';
  note: string;
};

export type ChartAnomalyException = {
  code: string;
  sourceRef: string;
  message: string;
  requiresManualReconciliation: true;
};

export function evaluateChartRowsAgainstEngine(input: {
  openedOn: string;
  rows: Array<{
    rowIndex: number;
    sourceCell: string;
    monthlyAmount: string;
    tenureMonths: number;
    annualRate: string;
    chartMaturityAmount: string;
  }>;
  registerRows?: Array<{
    rowRef: string;
    monthlyDue?: string;
    tenureMonths?: number;
    statedMaturity?: string;
    openingDate?: string;
    entries?: Array<{ date: string; amount: string; rate?: string; type: 'OPENING' | 'ADDITION' | 'REFUND' }>;
  }>;
}): {
  cells: ChartReconciliationCell[];
  exceptions: ChartAnomalyException[];
  matchedRows: number;
  varianceRows: number;
  fileHash: string;
} {
  const cells: ChartReconciliationCell[] = [];
  const exceptions: ChartAnomalyException[] = [];

  for (const row of input.rows) {
    const monthly = parseIndianCurrencyCell(row.monthlyAmount);
    const chartMat = parseIndianCurrencyCell(row.chartMaturityAmount);
    const rate = parseRateCell(row.annualRate);

    const syntheticTerms: NidhiDepositTerms = {
      currency: 'INR',
      minimumMonths: row.tenureMonths,
      maximumMonths: row.tenureMonths,
      allowedTenures: [row.tenureMonths],
      minimumAmount: monthly,
      maximumAmount: monthly,
      rateBands: [{
        minMonths: row.tenureMonths,
        maxMonths: row.tenureMonths,
        minAmount: monthly,
        maxAmount: monthly,
        annualRate: rate,
      }],
      calculation: 'SIMPLE_ACTUAL_365',
      rounding: 'HALF_UP',
      contributionFrequency: 'MONTHLY',
      firstContribution: 'OPENING',
      payoutFrequency: 'MATURITY',
      monthEnd: 'CLAMP',
      calendar: {
        version: 'cal-1',
        holidays: [],
        nonWorkingWeekdays: [],
        maturityShift: 'NONE',
        contributionHolidays: 'INCLUDE',
      },
      partialContributions: false,
      earlyContributions: false,
      lateContributions: false,
      closurePolicyRef: 'cls-review',
      taxPolicyRef: 'tax-review',
      disclosureVersionRef: 'disc-review',
    };

    const preview = calculateDepositPreview(syntheticTerms, {
      openedOn: input.openedOn,
      tenureMonths: row.tenureMonths,
      amount: monthly,
    });
    const engineMaturity = new DepositDecimal(preview.plannedPrincipal).plus(preview.grossInterest);
    const variance = new DepositDecimal(chartMat).minus(engineMaturity);
    const matched = variance.eq(0);

    cells.push({
      rowIndex: row.rowIndex,
      sourceCell: row.sourceCell,
      monthlyAmount: monthly,
      tenureMonths: row.tenureMonths,
      annualRate: rate,
      chartMaturityAmount: chartMat,
      engineMaturityAmount: engineMaturity.toFixed(2),
      varianceAmount: variance.toFixed(2),
      status: matched ? 'MATCHED' : 'VARIANCE_REVIEW_REQUIRED',
      note: matched
        ? 'Exact match with SIMPLE_ACTUAL_365'
        : `Variance ₹${variance.toFixed(2)} vs SIMPLE_ACTUAL_365 (${preview.openedOn}) — review required before contract use`,
    });
  }

  for (const reg of input.registerRows ?? []) {
    if (reg.monthlyDue && reg.tenureMonths && reg.statedMaturity) {
      const due = new DepositDecimal(parseIndianCurrencyCell(reg.monthlyDue));
      const mat = new DepositDecimal(parseIndianCurrencyCell(reg.statedMaturity));
      const totalContrib = due.times(reg.tenureMonths);
      if (mat.lt(totalContrib)) {
        exceptions.push({
          code: 'RD_REGISTER_MATURITY_BELOW_CONTRIBUTIONS',
          sourceRef: reg.rowRef,
          message: `Stated maturity ₹${mat.toFixed(2)} is below total scheduled contributions ₹${totalContrib.toFixed(2)} (${reg.tenureMonths} × ₹${due.toFixed(2)}). Do not auto-correct; obtain original contract.`,
          requiresManualReconciliation: true,
        });
      }
    }
    if (reg.entries && reg.entries.length > 0) {
      let prevDate = '';
      for (const entry of reg.entries) {
        if (entry.type === 'ADDITION' && !entry.rate) {
          exceptions.push({
            code: 'FD_MISSING_RATE_CARRY_FORWARD_BLOCKED',
            sourceRef: reg.rowRef,
            message: `Additional FD entry on ${entry.date} (₹${entry.amount}) has no explicit rate. Silent carry-forward is prohibited.`,
            requiresManualReconciliation: true,
          });
        }
        if (prevDate && entry.date < prevDate) {
          exceptions.push({
            code: 'FD_CHRONOLOGY_MISMATCH',
            sourceRef: reg.rowRef,
            message: `Entry date ${entry.date} precedes earlier ledger entry ${prevDate}. Reconcile contract chronology before migration.`,
            requiresManualReconciliation: true,
          });
        }
        if (entry.type === 'REFUND') {
          exceptions.push({
            code: 'FD_REFUND_CONTRACT_REVIEW_REQUIRED',
            sourceRef: reg.rowRef,
            message: `Refund entry ₹${entry.amount} on ${entry.date} requires confirmation whether separate FD closure or lawful partial refund.`,
            requiresManualReconciliation: true,
          });
        }
        prevDate = entry.date;
      }
    }
  }

  const fileHash = createHash('sha256')
    .update(JSON.stringify({ openedOn: input.openedOn, cells: cells.map((c) => [c.sourceCell, c.monthlyAmount, c.tenureMonths, c.chartMaturityAmount]), exceptions }))
    .digest('hex');

  return {
    cells,
    exceptions,
    matchedRows: cells.filter((c) => c.status === 'MATCHED').length,
    varianceRows: cells.filter((c) => c.status !== 'MATCHED').length,
    fileHash,
  };
}

export function buildWorkbookRdChartInput(openedOn: string) {
  const rows: Array<{
    rowIndex: number;
    sourceCell: string;
    monthlyAmount: string;
    tenureMonths: number;
    annualRate: string;
    chartMaturityAmount: string;
  }> = [];

  for (const r of ANONYMIZED_RD_CHART_ROWS) {
    for (const col of ANONYMIZED_RD_CHART_COLUMNS) {
      rows.push({
        rowIndex: r.rowIndex,
        sourceCell: `${r.sourceRow}:${col.tenureMonths}M`,
        monthlyAmount: r.monthlyAmount,
        tenureMonths: col.tenureMonths,
        annualRate: col.annualRate,
        chartMaturityAmount: r.values[col.tenureMonths],
      });
    }
  }

  return {
    openedOn,
    rows,
    registerRows: [
      {
        rowRef: 'RECURRING!Row10 (anonymized)',
        monthlyDue: '50000.00',
        tenureMonths: 36,
        statedMaturity: '213700.00',
      },
      {
        rowRef: 'Deposit!A12:D16 (anonymized)',
        entries: [
          { date: '2026-04-02', amount: '1350000.00', rate: '10.25', type: 'OPENING' as const },
          { date: '2026-06-11', amount: '500000.00', type: 'ADDITION' as const },
          { date: '2026-09-16', amount: '400000.00', type: 'ADDITION' as const },
        ],
      },
      {
        rowRef: 'Deposit!A19:D25 (anonymized)',
        entries: [
          { date: '2026-04-03', amount: '650000.00', rate: '10.25', type: 'OPENING' as const },
          { date: '2026-09-16', amount: '100000.00', type: 'REFUND' as const },
          { date: '2026-01-17', amount: '50000.00', type: 'ADDITION' as const },
          { date: '2026-10-27', amount: '100000.00', type: 'REFUND' as const },
        ],
      },
    ],
  };
}

export function parseCsvChartText(csvText: string, openedOn: string) {
  const lines = csvText.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error('NIDHI_CHART_CSV_EMPTY');
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  // Ignore any personal identity columns (name, aadhaar, pan, phone) without persisting or logging them
  const amtIdx = headers.findIndex((h) => h.includes('amount') || h.includes('due') || h.includes('month'));
  const tenureIdx = headers.findIndex((h) => h.includes('tenure') || h.includes('term'));
  const rateIdx = headers.findIndex((h) => h.includes('rate'));
  const matIdx = headers.findIndex((h) => h.includes('maturity'));

  const rows: Array<{
    rowIndex: number;
    sourceCell: string;
    monthlyAmount: string;
    tenureMonths: number;
    annualRate: string;
    chartMaturityAmount: string;
  }> = [];

  if (amtIdx >= 0 && tenureIdx >= 0 && rateIdx >= 0 && matIdx >= 0) {
    lines.slice(1).forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim());
      if (!cols[amtIdx] || !cols[matIdx]) return;
      rows.push({
        rowIndex: idx + 1,
        sourceCell: `CSV!R${idx + 2}`,
        monthlyAmount: parseIndianCurrencyCell(cols[amtIdx]),
        tenureMonths: Number(cols[tenureIdx]),
        annualRate: parseRateCell(cols[rateIdx]),
        chartMaturityAmount: parseIndianCurrencyCell(cols[matIdx]),
      });
    });
  } else {
    // Matrix format: MonthlyDue, 12m@9%, 24m@10%, 36m@11%
    const termCols = headers.slice(1).map((h, i) => {
      const m = h.match(/(\d+)\s*(?:m|yr|year).*?(\d+(?:\.\d+)?)\s*%?/i);
      if (!m) throw new Error('NIDHI_CHART_HEADER_INVALID');
      const rawTerm = Number(m[1]);
      const tenureMonths = /yr|year/i.test(h) ? rawTerm * 12 : rawTerm;
      return { colIndex: i + 1, tenureMonths, annualRate: m[2] };
    });
    lines.slice(1).forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim());
      if (!cols[0]) return;
      const monthly = parseIndianCurrencyCell(cols[0]);
      for (const tc of termCols) {
        if (!cols[tc.colIndex]) continue;
        rows.push({
          rowIndex: idx + 1,
          sourceCell: `CSV!R${idx + 2}C${tc.colIndex + 1}`,
          monthlyAmount: monthly,
          tenureMonths: tc.tenureMonths,
          annualRate: parseRateCell(tc.annualRate),
          chartMaturityAmount: parseIndianCurrencyCell(cols[tc.colIndex]),
        });
      }
    });
  }

  return evaluateChartRowsAgainstEngine({ openedOn, rows });
}

export const stageChartImportSchema = z.object({
  productVersionId: nidhiReference.optional(),
  kind: z.enum(['FD', 'RD']).default('RD'),
  fileName: z.string().trim().min(1).max(191),
  sheetName: z.string().trim().min(1).max(64),
  openedOn: z.iso.date(),
  sourceMode: z.enum(['WORKBOOK_CANDIDATE', 'CSV']).default('WORKBOOK_CANDIDATE'),
  csvText: z.string().max(100_000).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

export function stageDepositChartImport(
  actor: Actor,
  rawInput: z.input<typeof stageChartImportSchema>,
) {
  const parsed = stageChartImportSchema.parse(rawInput);
  const evaluated = parsed.sourceMode === 'CSV' && parsed.csvText
    ? parseCsvChartText(parsed.csvText, parsed.openedOn)
    : evaluateChartRowsAgainstEngine(buildWorkbookRdChartInput(parsed.openedOn));

  const status = evaluated.varianceRows > 0 || evaluated.exceptions.length > 0 ? 'BLOCKED' : 'STAGED';

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const created = await tx.nidhiDepositChartImport.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        productVersionId: parsed.productVersionId ?? null,
        kind: parsed.kind,
        fileName: parsed.fileName,
        sheetName: parsed.sheetName,
        fileHash: evaluated.fileHash,
        status,
        totalRows: evaluated.cells.length,
        matchedRows: evaluated.matchedRows,
        varianceRows: evaluated.varianceRows,
        exceptionCount: evaluated.exceptions.length,
        exceptionsJson: evaluated.exceptions as Prisma.InputJsonValue,
        reconciliationNotes: parsed.notes ?? 'Staged for calculation comparison; chart is not an automatic contractual formula.',
        makerId: actor.userId,
        rows: {
          create: evaluated.cells.map((cell) => ({
            rowIndex: cell.rowIndex,
            sourceCell: cell.sourceCell,
            monthlyAmount: cell.monthlyAmount,
            tenureMonths: cell.tenureMonths,
            annualRate: cell.annualRate,
            chartMaturityAmount: cell.chartMaturityAmount,
            engineMaturityAmount: cell.engineMaturityAmount,
            varianceAmount: cell.varianceAmount,
            status: cell.status,
            note: cell.note,
          })),
        },
      },
      include: { rows: { orderBy: [{ rowIndex: 'asc' }, { tenureMonths: 'asc' }] } },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_chart_import_staged',
        entityType: 'nidhi_deposit_chart_import',
        entityId: created.id,
        newValue: JSON.stringify({
          totalRows: created.totalRows,
          matchedRows: created.matchedRows,
          varianceRows: created.varianceRows,
          exceptionCount: created.exceptionCount,
          fileHash: created.fileHash,
        }),
      },
    });

    return created;
  });
}

export function reviewDepositChartImport(
  actor: Actor,
  input: { importId: string; decision: 'ACKNOWLEDGE_VARIANCES' | 'DISCARD'; notes: string },
) {
  const id = nidhiReference.parse(input.importId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const batch = await tx.nidhiDepositChartImport.findFirstOrThrow({
      where: { id, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
    });
    if (batch.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    const nextStatus = input.decision === 'DISCARD'
      ? 'DISCARDED'
      : batch.varianceRows > 0
        ? 'RECONCILED'
        : 'RECONCILED';
    const updated = await tx.nidhiDepositChartImport.update({
      where: { id: batch.id },
      data: {
        status: nextStatus,
        checkerId: actor.userId,
        reviewedAt: new Date(),
        reconciliationNotes: input.notes.trim().slice(0, 500),
      },
      include: { rows: { orderBy: [{ rowIndex: 'asc' }, { tenureMonths: 'asc' }] } },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_chart_import_reviewed',
        entityType: 'nidhi_deposit_chart_import',
        entityId: batch.id,
        newValue: JSON.stringify({ status: nextStatus, notes: input.notes.trim().slice(0, 200) }),
      },
    });
    return updated;
  });
}
