import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NIDHI_SANDBOX_COA } from '../lib/nidhi/activation';
import { NIDHI_CUSTOMER_PHASE4_API_PATH, isNidhiSandboxRoute, isNidhiWorkspaceRoute } from '../lib/nidhi/edition';
import {
  allocateLoanRepaymentInterestFirst,
  computeFdVectorSummary,
  computeRdEqualMonthComparison,
  computeSavingsActual365Interest,
  computeSavingsBalances,
  computeSecuredLoanEligibility,
} from '../lib/nidhi/phase4Calculators';
import { MONEY_SCOPED_MODELS, SCOPED_MODELS } from '../lib/scope';

test('Phase 4 FD-V1..FD-V4 calculation vectors', () => {
  // FD-V1: 50,000 INR, 12m, 8% annual, simple equal-month, maturity payout -> 4,000 interest, 54,000 total
  const v1 = computeFdVectorSummary({
    principal: '50000.00',
    annualRatePct: '8.00',
    tenureMonths: 12,
    method: 'SIMPLE_EQUAL_MONTHS',
    payoutFrequency: 'AT_MATURITY',
  });
  assert.equal(v1.grossInterest, '4000.00');
  assert.equal(v1.maturityGrossSettlement, '54000.00');

  // FD-V2: 100,000 INR, 12m, 10.25% monthly periodic -> 854.17 * 11 + residual, total gross 10,250.00
  const v2 = computeFdVectorSummary({
    principal: '100000.00',
    annualRatePct: '10.25',
    tenureMonths: 12,
    method: 'SIMPLE_EQUAL_MONTHS',
    payoutFrequency: 'MONTHLY',
  });
  assert.equal(v2.grossInterest, '10250.00');
  assert.equal(v2.periodicInstallments.length, 12);
  const sumPeriodic = v2.periodicInstallments.reduce((acc, cur) => acc + Math.round(Number(cur) * 100), 0);
  assert.equal(sumPeriodic, 1025000);

  // FD-V3: 10,000 INR, 8% annual, 31 days, simple actual/365 -> 67.95
  const v3 = computeFdVectorSummary({
    principal: '10000.00',
    annualRatePct: '8.00',
    eligibleDays: 31,
    method: 'SIMPLE_ACTUAL_365',
    payoutFrequency: 'AT_MATURITY',
  });
  assert.equal(v3.grossInterest, '67.95');

  // FD-V4: FD-V1 with 1,000 prior paid -> remaining 53,000.00
  const v4 = computeFdVectorSummary({
    principal: '50000.00',
    annualRatePct: '8.00',
    tenureMonths: 12,
    method: 'SIMPLE_EQUAL_MONTHS',
    payoutFrequency: 'AT_MATURITY',
    priorInterestPaid: '1000.00',
  });
  assert.equal(v4.remainingInterest, '3000.00');
  assert.equal(v4.maturityGrossSettlement, '53000.00');
});

test('Phase 4 RD-V2..RD-V3 equal-month chart comparison vectors', () => {
  const r12 = computeRdEqualMonthComparison({
    monthlyInstallment: '1000.00',
    months: 12,
    annualRatePct: '9.00',
    sourceMaturity: '12600.00',
  });
  assert.equal(r12.scheduledPrincipal, '12000.00');
  assert.equal(r12.calculatedMaturity, '12585.00');
  assert.equal(r12.varianceSourceMinusEngine, '15.00');

  const r24 = computeRdEqualMonthComparison({
    monthlyInstallment: '1000.00',
    months: 24,
    annualRatePct: '10.00',
    sourceMaturity: '26640.00',
  });
  assert.equal(r24.calculatedMaturity, '26500.00');
  assert.equal(r24.varianceSourceMinusEngine, '140.00');

  const r36 = computeRdEqualMonthComparison({
    monthlyInstallment: '1000.00',
    months: 36,
    annualRatePct: '11.00',
    sourceMaturity: '42740.00',
  });
  assert.equal(r36.calculatedMaturity, '42105.00');
  assert.equal(r36.varianceSourceMinusEngine, '635.00');
});

test('Phase 4 SAV-V1..SAV-V4 balance & interest vectors', () => {
  // SAV-V1 before clearance
  const s1Before = computeSavingsBalances({
    postedBalance: '5000.00',
    unclearedPendingNotPosted: '1000.00',
    holdAmount: '500.00',
  });
  assert.equal(s1Before.availableBalance, '4500.00');
  assert.equal(s1Before.pendingIncomingBalance, '1000.00');

  // SAV-V1 after clearance
  const s1After = computeSavingsBalances({
    postedBalance: '6000.00',
    unclearedPendingNotPosted: '0.00',
    holdAmount: '500.00',
  });
  assert.equal(s1After.availableBalance, '5500.00');

  // SAV-V2: cleared 5000, hold 500, min retained 200 -> maxWithdrawable 4300
  const s2 = computeSavingsBalances({
    postedBalance: '5000.00',
    holdAmount: '500.00',
    minMaintainedBalance: '200.00',
  });
  assert.equal(s2.maxWithdrawable, '4300.00');

  // SAV-V3: 10,000 * 4% * 30 / 365 = 32.88
  const s3 = computeSavingsActual365Interest({
    eligibleBalance: '10000.00',
    annualRatePct: '4.00',
    days: 30,
  });
  assert.equal(s3.grossInterest, '32.88');
  assert.equal(s3.netInterest, '32.88');
});

test('Phase 4 LON-V1..LON-V4 secured lending eligibility & allocation vectors', () => {
  // LON-V1: 100,000 * 70% = 70,000, headroom 60,000, scheme 80,000 -> max 60,000
  const l1Ok = computeSecuredLoanEligibility({
    recognizedCollateralValue: '100000.00',
    maxLtvPct: '70.00',
    memberHeadroom: '60000.00',
    schemeMaxPrincipal: '80000.00',
    requestedPrincipal: '60000.00',
  });
  assert.equal(l1Ok.maxPermitted, '60000.00');
  assert.equal(l1Ok.allowed, true);

  const l1Deny = computeSecuredLoanEligibility({
    recognizedCollateralValue: '100000.00',
    maxLtvPct: '70.00',
    memberHeadroom: '60000.00',
    schemeMaxPrincipal: '80000.00',
    requestedPrincipal: '60001.00',
  });
  assert.equal(l1Deny.allowed, false);

  // LON-V2: 60,000 principal, 600 accrued, 5,600 interest-first -> 55,000 principal
  const l2 = allocateLoanRepaymentInterestFirst({
    principalOutstanding: '60000.00',
    accruedInterestOutstanding: '600.00',
    receiptAmount: '5600.00',
  });
  assert.equal(l2.interestPaid, '600.00');
  assert.equal(l2.principalPaid, '5000.00');
  assert.equal(l2.nextPrincipalOutstanding, '55000.00');

  // LON-V3: 55,000 principal, 550 accrued, interest-only 550 -> principal remains 55,000
  const l3 = allocateLoanRepaymentInterestFirst({
    principalOutstanding: '55000.00',
    accruedInterestOutstanding: '550.00',
    receiptAmount: '550.00',
    allowPrincipalReduction: false,
  });
  assert.equal(l3.interestPaid, '550.00');
  assert.equal(l3.principalPaid, '0.00');
  assert.equal(l3.nextPrincipalOutstanding, '55000.00');

  // LON-V4: 55,000 + 550 = 55,550 -> 0.00
  const l4 = allocateLoanRepaymentInterestFirst({
    principalOutstanding: '55000.00',
    accruedInterestOutstanding: '550.00',
    receiptAmount: '55550.00',
  });
  assert.equal(l4.nextPrincipalOutstanding, '0.00');
  assert.equal(l4.nextInterestOutstanding, '0.00');
});

test('Phase 4 architectural invariants: scope, COA, edition allowlists, and UI fidelity', () => {
  const requiredScoped = [
    'NidhiSavingsSchemeVersion',
    'NidhiSavingsAccount',
    'NidhiSavingsTransaction',
    'NidhiSavingsHold',
    'NidhiSavingsInterestBatch',
    'NidhiLoanSchemeVersion',
    'NidhiCollateralValuation',
    'NidhiCollateralCustodyEvent',
  ] as const;
  for (const model of requiredScoped) {
    assert.ok(SCOPED_MODELS.includes(model), `${model} must be in SCOPED_MODELS`);
  }
  for (const moneyModel of ['NidhiSavingsAccount', 'NidhiSavingsTransaction', 'NidhiSavingsHold', 'NidhiSavingsInterestBatch']) {
    assert.ok(MONEY_SCOPED_MODELS.has(moneyModel), `${moneyModel} must be in MONEY_SCOPED_MODELS`);
  }
  assert.ok(NIDHI_SANDBOX_COA.some((c) => c.postingKey === 'savings_liability' && c.code === '2125'));

  const envKeys = [
    'NODE_ENV',
    'DEPLOYMENT_EDITION',
    'NIDHI_ENVIRONMENT',
    'NIDHI_TENANT_ID',
    'NIDHI_ORIGIN',
    'DATABASE_URL',
    'NIDHI_CUSTOMER_WORKSPACE',
  ] as const;
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));
  const mutableEnv = process.env as Record<string, string | undefined>;
  try {
    mutableEnv.NODE_ENV = 'test';
    mutableEnv.DEPLOYMENT_EDITION = 'NIDHI_CORE';
    mutableEnv.NIDHI_ENVIRONMENT = 'sandbox';
    mutableEnv.NIDHI_TENANT_ID = 't-test';
    mutableEnv.NIDHI_ORIGIN = 'http://127.0.0.1:3100';
    mutableEnv.DATABASE_URL = 'mysql://root:root@127.0.0.1:3306/nidhi_sandbox_local';
    mutableEnv.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_PHASE4_API_PATH, 'GET'), true);
    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_PHASE4_API_PATH, 'POST'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_PHASE4_API_PATH, 'POST'), true);
  } finally {
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) delete mutableEnv[key];
      else mutableEnv[key] = savedEnv[key];
    }
  }

  for (const uiFile of [
    'app/nidhi/app/company/setup/Phase4CompanySetupClient.tsx',
    'app/nidhi/app/deposits/SavingsWorkspacePanel.tsx',
  ]) {
    const src = readFileSync(uiFile, 'utf8');
    assert.doesNotMatch(src, /border-left\s*:/i, `${uiFile} must not use left-border accent stripes`);
  }
});
