import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeBranchAwareCompanyHeadroom,
  computeCumulativeWithholding,
  deriveTaxYearCode,
  normalizePercentInput,
  renderDisclosureDocument,
  resolveExpectedStatutoryRegime,
  sanitizeAndValidateDisclosureBody,
  validateClosureRuleSchedule,
  validateTaxRuleDefinition,
  wholeCalendarMonthsBetween,
} from '../lib/nidhi/phase3Calculators';
import { validateCompanyPolicyAgainstStatutoryBounds } from '../lib/nidhi/regulatory/bundleService';

test('P3-08-US01..US06: rate normalization, tenure bounds, NOF capacity headroom and branch sublimits', () => {
  assert.deepEqual(normalizePercentInput('8%'), { ok: true, value: '8.000000' });
  assert.deepEqual(normalizePercentInput('10.25'), { ok: true, value: '10.250000' });
  assert.equal(normalizePercentInput('8%%').ok, false);
  assert.equal(normalizePercentInput('').ok, false);

  // Tenure & rate bounds against statutory ceilings (12.5% RBI, FD 6-60, RD 12-60)
  const okBounds = validateCompanyPolicyAgainstStatutoryBounds({
    auditedNof: '4500000.00',
    maximumDepositLiability: '80000000.00',
    maximumDepositRatePct: '11.00',
    externalDepositRateCapPct: '12.50',
    minimumFdMonths: 6,
    minimumRdMonths: 12,
    maximumDepositMonths: 60,
  });
  assert.equal(okBounds.valid, true);

  assert.equal(
    validateCompanyPolicyAgainstStatutoryBounds({
      auditedNof: '4500000.00',
      maximumDepositRatePct: '13.00',
      externalDepositRateCapPct: '12.50',
    }).valid,
    false,
  );
  assert.equal(validateCompanyPolicyAgainstStatutoryBounds({ minimumFdMonths: 5 }).valid, false);
  assert.equal(validateCompanyPolicyAgainstStatutoryBounds({ minimumRdMonths: 11 }).valid, false);

  // P3-08-AC05A: NOF 45L -> 9Cr stat cap, 8Cr internal cap, 4.5Cr liab + 0.5Cr pending = 3Cr headroom
  const proj = computeBranchAwareCompanyHeadroom({
    auditedNof: '4500000.00',
    companyCeiling: '80000000.00',
    countedLiability: '45000000.00',
    pendingReservations: '5000000.00',
    includePendingInExposure: true,
    branchAllocations: [{ branchId: 'b1', allocatedCap: '50000000.00' }],
    branchExposure: { b1: { liability: '20000000.00', pending: '2000000.00' } },
  });
  assert.equal(proj.statutoryMaxDepositCap, '90000000.00');
  assert.equal(proj.availableHeadroom, '30000000.00');
  assert.equal(proj.branchAllocationsExceedCompanyCap, false);
  assert.equal(proj.branches[0].branchRemaining, '28000000.00');

  // P3-08-AC06A/B: 1L company headroom, 80k branch headroom -> 60k ok, 90k or second branch 50k exceeds
  const brProj = computeBranchAwareCompanyHeadroom({
    auditedNof: '4500000.00',
    companyCeiling: '100000.00',
    countedLiability: '0.00',
    pendingReservations: '0.00',
    includePendingInExposure: true,
    branchAllocations: [
      { branchId: 'b1', allocatedCap: '80000.00' },
      { branchId: 'b2', allocatedCap: '20000.00' },
    ],
    branchExposure: { b1: { liability: '0.00', pending: '60000.00' }, b2: { liability: '0.00', pending: '0.00' } },
  });
  assert.equal(brProj.branches[0].effectiveAvailableHeadroom, '20000.00');
  assert.equal(brProj.availableHeadroom, '100000.00');
});

test('P3-09A-US01..US07: 1961 vs 2025 April 1 tax transition, per-branch aggregation ban, exemptions & vectors', () => {
  assert.equal(deriveTaxYearCode('2026-03-31'), 'FY_2025_26');
  assert.equal(deriveTaxYearCode('2026-04-01'), 'FY_2026_27');
  assert.equal(resolveExpectedStatutoryRegime('2026-03-31').regime, 'ITA_1961');
  assert.equal(resolveExpectedStatutoryRegime('2026-04-01').regime, 'ITA_2025');

  // P3-09A-AC01B: Reject old 194A for post-April-2026 event without mapped transition
  const invalidTransition = validateTaxRuleDefinition({
    taxRegime: 'ITA_1961',
    statutorySectionRef: 'Section 194A',
    appliesFrom: '2026-04-01',
    appliesUntil: '2027-04-01',
    thresholdMode: 'FULL_BASE_ON_CROSSING',
    aggregationScope: 'COMPANY_PAN_TAX_YEAR',
    ratePct: '10.00',
    missingPanRatePct: '20.00',
  });
  assert.equal(invalidTransition.valid, false);

  // P3-09A-AC04B: Reject PER_BRANCH aggregation
  const perBranch = validateTaxRuleDefinition({
    taxRegime: 'ITA_2025',
    statutorySectionRef: 'Section 393',
    appliesFrom: '2026-04-01',
    appliesUntil: '2027-04-01',
    thresholdMode: 'FULL_BASE_ON_CROSSING',
    aggregationScope: 'PER_BRANCH',
    ratePct: '10.00',
    missingPanRatePct: '20.00',
  });
  assert.equal(perBranch.valid, false);
  assert.equal(perBranch.code, 'NIDHI_WITHHOLDING_BRANCH_AGG_FORBIDDEN');

  // P3-09A-AC08A: Gross 10,000, 10%, threshold 0 -> tax 1,000, net 9,000
  const vec = computeCumulativeWithholding({
    triggerDate: '2026-05-01',
    taxYearCode: 'FY_2026_27',
    taxRegime: 'ITA_2025',
    thresholdAmount: '0.00',
    thresholdMode: 'FULL_BASE_ON_CROSSING',
    ratePct: '10.00',
    missingPanRatePct: '20.00',
    panVerified: true,
    priorCumulativeGross: '0.00',
    priorCumulativeTax: '0.00',
    grossInterest: '10000.00',
    roundingMode: 'HALF_UP',
  });
  assert.equal(vec.taxDeducted, '1000.00');
  assert.equal(vec.netInterest, '9000.00');

  // P3-09A-AC03A: Full-base crossing 35k + 10k > 40k -> cumulative 45k * 10% = 4,500
  const crossing = computeCumulativeWithholding({
    triggerDate: '2026-06-01',
    taxYearCode: 'FY_2026_27',
    taxRegime: 'ITA_2025',
    thresholdAmount: '40000.00',
    thresholdMode: 'FULL_BASE_ON_CROSSING',
    ratePct: '10.00',
    missingPanRatePct: '20.00',
    panVerified: true,
    priorCumulativeGross: '35000.00',
    priorCumulativeTax: '0.00',
    grossInterest: '10000.00',
    roundingMode: 'HALF_UP',
  });
  assert.equal(crossing.taxDeducted, '4500.00');
  assert.equal(crossing.netInterest, '5500.00');

  // P3-09A-AC07A: Prior credit already taxed retains 0.00 second deduction on payout
  const paidLater = computeCumulativeWithholding({
    triggerDate: '2026-04-02',
    taxYearCode: 'FY_2025_26',
    taxRegime: 'ITA_1961',
    thresholdAmount: '0.00',
    thresholdMode: 'FULL_BASE_ON_CROSSING',
    ratePct: '10.00',
    missingPanRatePct: '20.00',
    panVerified: true,
    priorCumulativeGross: '10000.00',
    priorCumulativeTax: '1000.00',
    grossInterest: '9000.00',
    roundingMode: 'HALF_UP',
    parentTaxAlreadyBooked: true,
  });
  assert.equal(paidLater.taxDeducted, '0.00');
  assert.equal(paidLater.reasonCode, 'PRIOR_CREDIT_EVENT_ALREADY_TAXED');
});

test('P3-09B & P3-09C: exact calendar month boundaries, 30-day ban, XSS rejection & render digest', () => {
  assert.equal(wholeCalendarMonthsBetween('2026-01-31', '2026-04-29'), 2);
  assert.equal(wholeCalendarMonthsBetween('2026-01-31', '2026-04-30'), 3);
  assert.equal(wholeCalendarMonthsBetween('2026-01-31', '2026-07-31'), 6);

  const badConv = validateClosureRuleSchedule({
    monthConvention: '30_DAY_MONTH',
    minLockInMonths: 3,
    noInterestBeforeMonths: 6,
    penaltyRateReductionPct: '2.00',
    maximumCompanyRatePct: '11.00',
    elapsedRateSchedule: [{ fromMonths: 6, toMonths: 12, annualRate: '8.00' }],
  });
  assert.equal(badConv.valid, false);
  assert.equal(badConv.code, 'NIDHI_CLOSURE_30_DAY_CONVENTION_FORBIDDEN');

  const okCls = validateClosureRuleSchedule({
    monthConvention: 'EXACT_CALENDAR_MONTH',
    minLockInMonths: 3,
    noInterestBeforeMonths: 6,
    penaltyRateReductionPct: '2.00',
    maximumCompanyRatePct: '11.00',
    elapsedRateSchedule: [
      { fromMonths: 6, toMonths: 12, annualRate: '8.00' },
      { fromMonths: 13, toMonths: 36, annualRate: '9.50' },
    ],
  });
  assert.equal(okCls.valid, true);

  const xss = sanitizeAndValidateDisclosureBody({
    bodyMarkdown: '{{sandboxNotice}} <script>alert(1)</script> terms',
    requiredNotices: ['Rule 12 notice'],
    depositKind: 'FD',
  });
  assert.equal(xss.valid, false);
  assert.equal(xss.code, 'NIDHI_DISCLOSURE_UNSAFE_HTML_FORBIDDEN');

  const badVar = sanitizeAndValidateDisclosureBody({
    bodyMarkdown: '{{sandboxNotice}} Principal: {{unknownField}} with Rule 12 terms.',
    requiredNotices: ['Rule 12 notice'],
    depositKind: 'FD',
  });
  assert.equal(badVar.valid, false);
  assert.equal(badVar.code, 'NIDHI_DISCLOSURE_UNKNOWN_MERGE_FIELD');

  const validBody = '{{sandboxNotice}} Member {{memberName}} Principal INR {{principalAmount}} at {{annualRatePct}}% for {{tenureMonths}}m.';
  const okSan = sanitizeAndValidateDisclosureBody({
    bodyMarkdown: validBody,
    requiredNotices: ['Rule 12 notice'],
    depositKind: 'FD',
  });
  assert.equal(okSan.valid, true);
  const rendered = renderDisclosureDocument(validBody, {
    sandboxNotice: 'DEMO / NOT FOR FINANCIAL USE',
    memberName: 'Priya S.',
    principalAmount: '50000.00',
    annualRatePct: '8.00',
    tenureMonths: '12',
  });
  assert.match(rendered.renderedText, /50000\.00/);
  assert.match(rendered.renderedText, /SANDBOX DEMO DOCUMENT/);
  assert.equal(rendered.renderedDigest.length, 64);

  // P3-09B-AC01B: Reject lock-in < 3m and no-interest < 6m (Rule 13(6))
  const lowLockIn = validateClosureRuleSchedule({
    monthConvention: 'EXACT_CALENDAR_MONTH',
    minLockInMonths: 2,
    noInterestBeforeMonths: 4,
    penaltyRateReductionPct: '2.00',
    maximumCompanyRatePct: '11.00',
    elapsedRateSchedule: [{ fromMonths: 6, toMonths: 12, annualRate: '8.00' }],
  });
  assert.equal(lowLockIn.valid, false);
  assert.equal(lowLockIn.code, 'NIDHI_DEPOSIT_CLOSURE_RULE_INVALID');

  // P3-09B-AC03B: Reject overlapping elapsed-rate bands
  const overlapClosure = validateClosureRuleSchedule({
    monthConvention: 'EXACT_CALENDAR_MONTH',
    minLockInMonths: 3,
    noInterestBeforeMonths: 6,
    penaltyRateReductionPct: '2.00',
    maximumCompanyRatePct: '11.00',
    elapsedRateSchedule: [
      { fromMonths: 6, toMonths: 12, annualRate: '8.00' },
      { fromMonths: 12, toMonths: 24, annualRate: '9.00' },
    ],
  });
  assert.equal(overlapClosure.valid, false);
  assert.equal(overlapClosure.code, 'NIDHI_DEPOSIT_CLOSURE_RATE_OVERLAP');

  // P3-09C-AC01B: Reject missing required notices or missing sandbox notice
  const missingNotice = sanitizeAndValidateDisclosureBody({
    bodyMarkdown: '{{sandboxNotice}} Valid member terms with principal {{principalAmount}}.',
    requiredNotices: [],
    depositKind: 'FD',
  });
  assert.equal(missingNotice.valid, false);
  assert.equal(missingNotice.code, 'NIDHI_DISCLOSURE_REQUIRED_NOTICES_MISSING');

  const missingSandbox = sanitizeAndValidateDisclosureBody({
    bodyMarkdown: 'Member {{memberName}} deposit declaration at INR {{principalAmount}}.',
    requiredNotices: ['Rule 12 statutory notice'],
    depositKind: 'FD',
  });
  assert.equal(missingSandbox.valid, false);
  assert.equal(missingSandbox.code, 'NIDHI_DISCLOSURE_SANDBOX_NOTICE_REQUIRED');
});
