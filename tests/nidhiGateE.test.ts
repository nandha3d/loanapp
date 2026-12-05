import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNidhiLoanFundingDraft,
  buildNidhiReducingBalanceSchedule,
  computeNidhiMonthlySimpleInterest,
  validateNidhiSecuredLoanPolicy,
} from '@/lib/nidhi/lending';
import { nidhiPostingMatrixHash } from '@/lib/accounting/nidhiPostingPlan';
import { isNidhiSandboxRoute } from '@/lib/nidhi/edition';

const baseInput = {
  tenantId: 'tenant-nidhi-1',
  appType: 'microlending',
  branchId: 'branch-1',
  memberStatus: 'approved',
  isFirstNamedJointHolder: true,
  collateralClass: 'GOLD',
  assessedValue: '100000.00',
  requestedPrincipal: '80000.00',
  tenureMonths: 12,
  annualRatePct: 14.75,
  highestDepositRatePct: 8.0,
  existingMemberExposure: '0.00',
  memberExposureCap: '1000000.00',
};

test('Gold LTV (80% max, <=12 months) and Property LTV (50% max, <=84 months) enforce exact caps', () => {
  const okGold = validateNidhiSecuredLoanPolicy(baseInput);
  assert.equal(okGold.maxEligibleAmount, '80000.00');
  assert.equal(okGold.ltvPct, '80.00');

  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, requestedPrincipal: '80000.01' }),
    /NIDHI_LTV_EXCEEDED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, tenureMonths: 13 }),
    /NIDHI_TENURE_EXCEEDS_STATUTORY_MAX/,
  );

  const okProp = validateNidhiSecuredLoanPolicy({
    ...baseInput,
    collateralClass: 'PROPERTY',
    assessedValue: '1000000.00',
    requestedPrincipal: '500000.00',
    tenureMonths: 84,
  });
  assert.equal(okProp.maxEligibleAmount, '500000.00');

  assert.throws(
    () =>
      validateNidhiSecuredLoanPolicy({
        ...baseInput,
        collateralClass: 'PROPERTY',
        assessedValue: '1000000.00',
        requestedPrincipal: '500000.01',
        tenureMonths: 84,
      }),
    /NIDHI_LTV_EXCEEDED/,
  );
});

test('Unsecured, prohibited funding, non-member, joint-holder, stale valuation, and unapproved 15.75% step are denied', () => {
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, collateralClass: 'UNSECURED' }),
    /NIDHI_PROHIBITED_COLLATERAL_OR_UNSECURED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, collateralClass: 'GOVT_SECURITY' }),
    /NIDHI_COLLATERAL_CLASS_GATED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, fundingSource: 'BANK_BORROWING' }),
    /NIDHI_RULE_6L_BORROW_TO_ON_LEND_PROHIBITED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, memberStatus: 'draft' }),
    /NIDHI_MEMBER_NOT_ELIGIBLE/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, isFirstNamedJointHolder: false }),
    /NIDHI_FIRST_NAMED_JOINT_HOLDER_REQUIRED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, valuationAgeDays: 45 }),
    /NIDHI_STALE_COLLATERAL_VALUATION/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, allowUnapprovedRateStep: true }),
    /NIDHI_UNAPPROVED_RATE_STEP_PROHIBITED/,
  );
  assert.throws(
    () => validateNidhiSecuredLoanPolicy({ ...baseInput, annualRatePct: 16.0, highestDepositRatePct: 8.0 }),
    /NIDHI_RULE_16_RATE_EXCEEDS_CAP/,
  );
});

test('FD-backed loan enforces FD maturity >= loan maturity and blocks concurrent pledge', () => {
  assert.throws(
    () =>
      validateNidhiSecuredLoanPolicy({
        ...baseInput,
        collateralClass: 'FD_LIEN',
        fdMaturityDate: new Date('2027-01-01'),
        loanMaturityDate: new Date('2027-06-01'),
      }),
    /NIDHI_FD_MATURITY_BEFORE_LOAN_MATURITY/,
  );
  assert.throws(
    () =>
      validateNidhiSecuredLoanPolicy({
        ...baseInput,
        collateralClass: 'FD_LIEN',
        fdMaturityDate: new Date('2028-01-01'),
        loanMaturityDate: new Date('2027-06-01'),
        fdAlreadyLiened: true,
      }),
    /NIDHI_FD_ALREADY_LIENED_CONCURRENT_PLEDGE/,
  );
});

test('Pure reducing-balance simple monthly accrual matches 14.75% synthetic scenario and absorbs final residual', () => {
  assert.equal(computeNidhiMonthlySimpleInterest('100000.00', 14.75), '1229.17');
  assert.equal(computeNidhiMonthlySimpleInterest('90000.00', 14.75), '1106.25');

  const schedule = buildNidhiReducingBalanceSchedule({
    principal: '100000.00',
    annualRatePct: 14.75,
    tenureMonths: 10,
    startDate: new Date('2026-12-01T00:00:00.000Z'),
  });
  assert.equal(schedule.length, 10);
  assert.equal(schedule[0].interestComponent, '1229.17');
  assert.equal(schedule[1].openingPrincipal, '90000.00');
  assert.equal(schedule[1].interestComponent, '1106.25');
  assert.equal(schedule[9].closingPrincipal, '0.00');

  const accounts = {
    loan_receivable: '1310',
    bank_account: '1200',
  } as const;
  const matrix = { version: 'v1', accounts };
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = nidhiPostingMatrixHash(matrix);

  const draft = buildNidhiLoanFundingDraft(
    { tenantId: 'tenant-nidhi-1', appType: 'microlending', branchId: 'branch-1', userId: 'user-checker', role: 'superadmin' },
    matrix,
    {
      sourceRef: 'nl-001',
      sequence: 1,
      businessDate: '2026-12-04',
      loanId: 'loan-1',
      principal: '80000.00',
    },
  );
  assert.equal(draft.plan.lines.length, 2);
  assert.ok(draft.intentReference.startsWith('ledger-'));
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/loans/quote', 'POST'), true);
});


import { buildNidhiLoanSanctionIntent, classifyNidhiLoanNpa } from '@/lib/nidhi/lending';

test('Rule 20 NPA classification and deterministic sanction intent work at paise precision', () => {
  assert.deepEqual(
    classifyNidhiLoanNpa({ daysOverdue: 0, outstandingPrincipal: '100000.00', isSecured: true }),
    { bucket: 'STANDARD', ratePct: '0.40', provisionAmount: '400.00' },
  );
  assert.deepEqual(
    classifyNidhiLoanNpa({ daysOverdue: 95, monthsInNpa: 3, outstandingPrincipal: '100000.00', isSecured: true }),
    { bucket: 'SUB_STANDARD', ratePct: '15.00', provisionAmount: '15000.00' },
  );
  assert.deepEqual(
    classifyNidhiLoanNpa({ daysOverdue: 400, monthsInNpa: 14, outstandingPrincipal: '100000.00', isSecured: true }),
    { bucket: 'DOUBTFUL_D1', ratePct: '25.00', provisionAmount: '25000.00' },
  );
  assert.deepEqual(
    classifyNidhiLoanNpa({ daysOverdue: 400, monthsInNpa: 14, outstandingPrincipal: '100000.00', isSecured: false }),
    { bucket: 'DOUBTFUL_D1', ratePct: '100.00', provisionAmount: '100000.00' },
  );

  const intent = buildNidhiLoanSanctionIntent(
    { tenantId: 't1', appType: 'microlending', branchId: 'b1', userId: 'u1', role: 'admin' },
    {
      loanCode: 'NL-100',
      customerId: 'c1',
      collateralClass: 'FD_LIEN',
      collateralId: 'fd-1',
      requestedPrincipal: '80000.00',
      tenureMonths: 12,
      annualRatePct: 14.75,
      startDate: new Date('2026-12-05T00:00:00.000Z'),
      memberExposureCap: '200000.00',
      policyVersionId: 'pol-1',
    },
  );
  assert.ok(intent.startsWith('nidhi-'));
  assert.equal(isNidhiSandboxRoute('/nidhi/loans', 'GET'), true);
});
