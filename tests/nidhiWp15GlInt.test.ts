import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildNidhiFinancialStatements,
  computeFyCarryForwardLines,
  formatStatementCsv,
} from '../lib/accounting/nidhiStatements';
import { calculateDepositPreview } from '../lib/nidhi/deposits/calculation';
import {
  buildDepositCalculationTrace,
  buildLoanCalculationTrace,
  buildPreviewDepositTerms,
  evaluateWithholdingTrace,
} from '../lib/nidhi/deposits/calculationTrace';
import { isNidhiTallySource, renderTallyVoucherXml } from '../lib/accounting/tallyExport';
import { NIDHI_JOURNAL_SOURCE } from '../lib/accounting/postingKeys';
import { validateDepositTerms, type NidhiDepositTerms } from '../lib/nidhi/deposits/terms';
import { buildNidhiReducingBalanceSchedule } from '../lib/nidhi/lending';
import { Prisma } from '@prisma/client';

function sampleFdTerms(calculation: NidhiDepositTerms['calculation']): NidhiDepositTerms {
  return {
    currency: 'INR',
    minimumMonths: 1,
    maximumMonths: 120,
    minimumAmount: '1000.00',
    maximumAmount: '10000000.00',
    rateBands: [{ minMonths: 1, maxMonths: 120, minAmount: '1000.00', maxAmount: '10000000.00', annualRate: '8.000000' }],
    calculation,
    rounding: 'HALF_UP',
    contributionFrequency: 'LUMP_SUM',
    firstContribution: 'OPENING',
    payoutFrequency: 'MATURITY',
    monthEnd: 'PRESERVE_END',
    calendar: {
      version: 'synthetic-cal-v1',
      holidays: [],
      nonWorkingWeekdays: [],
      maturityShift: 'NONE',
      contributionHolidays: 'INCLUDE',
    },
    partialContributions: false,
    earlyContributions: false,
    lateContributions: false,
    closurePolicyRef: 'cls-v1',
    taxPolicyRef: 'tax-v1',
    disclosureVersionRef: 'disc-v1',
  };
}

test('US-INT-001: FD quarterly compounding, leap-year actual/365, and month-end preservation', () => {
  // Validated synthetic vectors (pending CA/CS signature)
  const qTerms = sampleFdTerms('COMPOUND_QUARTERLY_ACTUAL_365');
  validateDepositTerms('FD', qTerms, {
    minimumFdMonths: 1,
    minimumRdMonths: 1,
    maximumMonths: 120,
    maximumRate: new Prisma.Decimal('15.000000'),
  });

  // Leap year 2024: 2024-01-01 to 2025-01-01 = 366 actual days; Q1(91d) + Q2(91d) + Q3(92d) + Q4(92d)
  const qPreview = calculateDepositPreview(qTerms, {
    openedOn: '2024-01-01',
    tenureMonths: 12,
    amount: '100000.00',
  });
  const simplePreview = calculateDepositPreview(sampleFdTerms('SIMPLE_ACTUAL_365'), {
    openedOn: '2024-01-01',
    tenureMonths: 12,
    amount: '100000.00',
  });
  // Compounding strictly exceeds simple 366-day interest (100000 * 8 * 366 / 36500 = 8021.92)
  assert.equal(simplePreview.grossInterest, '8021.92');
  assert.equal(Number(qPreview.grossInterest) > Number(simplePreview.grossInterest), true);
  assert.equal(qPreview.grossInterest, '8266.48');

  // Irregular month-end clamping on Feb 29 (2024 leap) vs Feb 28 (2025 non-leap)
  const leapMonthEnd = calculateDepositPreview(sampleFdTerms('SIMPLE_ACTUAL_365'), {
    openedOn: '2024-01-31',
    tenureMonths: 1,
    amount: '50000.00',
  });
  assert.equal(leapMonthEnd.maturityDate, '2024-02-29');

  const nonLeapMonthEnd = calculateDepositPreview(sampleFdTerms('SIMPLE_ACTUAL_365'), {
    openedOn: '2025-01-31',
    tenureMonths: 1,
    amount: '50000.00',
  });
  assert.equal(nonLeapMonthEnd.maturityDate, '2025-02-28');
});

test('US-INT-002 & US-INT-005: Loan reducing-balance trace reconciles principal & produces deterministic hash', () => {
  const start = '2026-01-15';
  const trace = buildLoanCalculationTrace({
    principal: '100000.00',
    annualRatePct: 14.75,
    tenureMonths: 7, // uneven division -> remainder absorbed on instalment #7
    startDate: start,
    subjectRef: 'MEMBER-0001999',
  });
  assert.equal(trace.principalReconciled, true);
  assert.equal(trace.totalPrincipalScheduled, '100000.00');
  assert.equal(trace.steps[0]?.interestComponent, '1229.17'); // 100000 * 14.75 / 1200 rounded half-up
  assert.equal(trace.steps[6]?.closingPrincipal, '0.00');
  assert.equal(trace.maskedSubjectRef.endsWith('1999'), true);
  assert.equal(trace.maskedSubjectRef.includes('MEMBER-0001999'), false);
  assert.equal(trace.caSignoffStatus, 'pending CA/CS signature');

  const directSchedule = buildNidhiReducingBalanceSchedule({
    principal: '100000.00',
    annualRatePct: 14.75,
    tenureMonths: 7,
    startDate: new Date(`${start}T00:00:00.000Z`),
  });
  assert.deepEqual(trace.steps, directSchedule);

  const traceRepeat = buildLoanCalculationTrace({
    principal: '100000.00',
    annualRatePct: 14.75,
    tenureMonths: 7,
    startDate: start,
    subjectRef: 'OTHER-ID-9999',
  });
  assert.equal(trace.traceHash, traceRepeat.traceHash);

  const depTrace = buildDepositCalculationTrace(sampleFdTerms('COMPOUND_QUARTERLY_ACTUAL_365'), {
    openedOn: '2024-01-01',
    tenureMonths: 12,
    amount: '100000.00',
    subjectRef: 'FD-100999',
  });
  assert.equal(depTrace.grossInterest, '8266.48');
  assert.equal(depTrace.steps.length, 1);
  assert.match(depTrace.traceHash, /^[a-f0-9]{64}$/);
});

test('US-INT-004: Tax withholding handles threshold, missing-PAN elevated rate, 15G/15H exemption, and net reconciliation', () => {
  const exempt15G = evaluateWithholdingTrace({
    grossAmount: '75000.00',
    thresholdAmount: '50000.00',
    ratePct: '10.000000',
    missingPanRatePct: '20.000000',
    hasValidPan: true,
    declaration15G15HVerified: true,
  });
  assert.equal(exempt15G.taxAmount, '0.00');
  assert.equal(exempt15G.netAmount, '75000.00');
  assert.equal(exempt15G.reason, 'DECLARATION_15G_15H_EXEMPT');
  assert.equal(exempt15G.reconciled, true);

  const missingPan = evaluateWithholdingTrace({
    grossAmount: '30000.00',
    thresholdAmount: '50000.00',
    ratePct: '10.000000',
    missingPanRatePct: '20.000000',
    hasValidPan: false,
  });
  assert.equal(missingPan.taxAmount, '6000.00');
  assert.equal(missingPan.netAmount, '24000.00');
  assert.equal(missingPan.requiresReview, true);
  assert.equal(missingPan.reason, 'MISSING_PAN_ELEVATED_RATE');
  assert.equal(missingPan.reconciled, true);

  const exceeded = evaluateWithholdingTrace({
    grossAmount: '60000.00',
    thresholdAmount: '50000.00',
    ratePct: '10.000000',
    missingPanRatePct: '20.000000',
    hasValidPan: true,
  });
  assert.equal(exceeded.taxAmount, '6000.00');
  assert.equal(exceeded.netAmount, '54000.00');
  assert.equal(exceeded.requiresReview, false);
});

test('US-GL-006 & US-GL-007: Statements, inter-office eliminations, FY carry-forward, and CSV parity', () => {
  const accounts = [
    { id: 'cash', code: '1101', name: 'Branch Cash', classType: 'asset', subType: 'cash' },
    { id: 'bank', code: '1201', name: 'Bank', classType: 'asset', subType: 'bank' },
    { id: 'clr', code: '1390', name: 'Interbranch Clearing', classType: 'asset', subType: 'clearing' },
    { id: 'fd', code: '2110', name: 'FD Liability', classType: 'liability', subType: 'deposit' },
    { id: 'eq', code: '3110', name: 'Share Capital', classType: 'equity', subType: 'capital' },
    { id: 're', code: '3200', name: 'Retained Earnings', classType: 'equity', subType: 'reserves' },
    { id: 'inc', code: '4110', name: 'Loan Interest Income', classType: 'income', subType: 'interest_income' },
    { id: 'exp', code: '5110', name: 'Deposit Interest Expense', classType: 'expense', subType: 'interest_expense' },
  ];

  // Cash +100000 (FD), Bank +102000 (100000 Capital + 5000 Income - 3000 Expense), Clearing net = 0 (1000 Dr / 1000 Cr)
  const sums = [
    { accountId: 'cash', debit: '100000.00', credit: '0.00' },
    { accountId: 'fd', debit: '0.00', credit: '100000.00' },
    { accountId: 'bank', debit: '105000.00', credit: '3000.00' },
    { accountId: 'eq', debit: '0.00', credit: '100000.00' },
    { accountId: 'inc', debit: '0.00', credit: '5000.00' },
    { accountId: 'exp', debit: '3000.00', credit: '0.00' },
    { accountId: 'clr', debit: '1000.00', credit: '1000.00' },
  ];

  const consolidated = buildNidhiFinancialStatements(accounts, sums, { consolidated: true });
  assert.equal(consolidated.trialBalance.isBalanced, true);
  assert.equal(consolidated.profitAndLoss.totalIncome, '5000.00');
  assert.equal(consolidated.profitAndLoss.totalExpense, '3000.00');
  assert.equal(consolidated.profitAndLoss.netSurplus, '2000.00');
  assert.equal(consolidated.balanceSheet.totalAssets, '202000.00');
  assert.equal(consolidated.balanceSheet.totalLiabilitiesAndEquity, '202000.00');
  assert.equal(consolidated.balanceSheet.isBalanced, true);
  assert.equal(consolidated.cashBankBook.netBalance, '202000.00');
  assert.equal(consolidated.eliminations.eliminatedAccounts.length, 1);
  assert.equal(consolidated.eliminations.hasUnreconciledElimination, false);

  const plCsv = formatStatementCsv('pl', consolidated, { demoWatermark: true, mode: 'hosted_demo', asOf: '2026-03-31' });
  assert.match(plCsv.csv, /DEMO \/ NOT FOR FINANCIAL USE/);
  assert.match(plCsv.csv, /"Net Surplus \/ \(Deficit\)","","","2000\.00"/);

  const cf = computeFyCarryForwardLines(accounts, sums, 're');
  assert.equal(cf.netSurplus, '2000.00');
  assert.equal(cf.totalDebit, '5000.00');
  assert.equal(cf.totalCredit, '5000.00');
  assert.equal(cf.lines.length, 3);
});

test('Tally export includes Nidhi manual vouchers and FY carry-forward with exact decimal sign convention', () => {
  assert.equal(isNidhiTallySource(NIDHI_JOURNAL_SOURCE), true);
  assert.equal(isNidhiTallySource('nidhi_manual_voucher'), true);
  assert.equal(isNidhiTallySource('nidhi_fy_carry_forward'), true);
  assert.equal(isNidhiTallySource('loan_origination'), false);
  assert.equal(isNidhiTallySource(null), false);

  const xml = renderTallyVoucherXml(
    [
      {
        id: 'je-manual-1',
        entryDate: new Date('2026-06-15T18:30:00.000Z'),
        entryNo: 'MV-001',
        voucherType: 'Journal',
        sourceType: 'nidhi_manual_voucher',
        narration: 'Audit adjustment',
        lines: [
          { debit: new Prisma.Decimal('1250.50'), credit: new Prisma.Decimal('0.00'), account: { name: 'Bank' } },
          { debit: new Prisma.Decimal('0.00'), credit: new Prisma.Decimal('1250.50'), account: { name: 'Interest Income' } },
        ],
      },
      {
        id: 'je-cf-1',
        entryDate: new Date('2026-03-31T00:00:00.000Z'),
        entryNo: 'FY-CF-2025-26',
        voucherType: 'Journal',
        sourceType: 'nidhi_fy_carry_forward',
        narration: 'Year end close',
        lines: [
          { debit: new Prisma.Decimal('5000.00'), credit: new Prisma.Decimal('0.00'), account: { name: 'Interest Income' } },
          { debit: new Prisma.Decimal('0.00'), credit: new Prisma.Decimal('5000.00'), account: { name: 'Retained Earnings' } },
        ],
      },
    ],
    'Test Nidhi Co',
  );

  assert.match(xml, /<SVCURRENTCOMPANY>Test Nidhi Co<\/SVCURRENTCOMPANY>/);
  assert.match(xml, /<VOUCHERNUMBER>MV-001<\/VOUCHERNUMBER>/);
  assert.match(xml, /<DATE>20260615<\/DATE>/);
  assert.match(xml, /<AMOUNT>-1250\.50<\/AMOUNT>/);
  assert.match(xml, /<AMOUNT>1250\.50<\/AMOUNT>/);
  assert.match(xml, /<VOUCHERNUMBER>FY-CF-2025-26<\/VOUCHERNUMBER>/);
  assert.match(xml, /<AMOUNT>-5000\.00<\/AMOUNT>/);
  assert.match(xml, /<AMOUNT>5000\.00<\/AMOUNT>/);
});

test('buildPreviewDepositTerms returns valid depositTerms for all calculation modes', () => {
  for (const calculation of ['COMPOUND_QUARTERLY_ACTUAL_365', 'SIMPLE_ACTUAL_365', 'SIMPLE_EQUAL_MONTHS'] as const) {
    const terms = buildPreviewDepositTerms({ annualRate: '8.500000', calculation });
    assert.equal(terms.calculation, calculation);
    assert.equal(terms.rateBands[0]?.annualRate, '8.500000');
    assert.doesNotThrow(() =>
      validateDepositTerms('FD', terms, {
        minimumFdMonths: 1,
        minimumRdMonths: 1,
        maximumMonths: 120,
        maximumRate: new Prisma.Decimal('15.000000'),
      }),
    );
  }
});
