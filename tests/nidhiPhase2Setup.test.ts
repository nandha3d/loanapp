import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computePhase2ReadinessProjection,
  evaluateBranchLimitHeadroom,
  evaluateBranchRule10Eligibility,
  evaluateCoaRoleCatalogue,
  evaluateShareTermsStatutoryAndOverlap,
  REQUIRED_COA_ROLE_CATALOGUE,
  validateOpeningBalanceSnapshot,
} from '../lib/nidhi/phase2Calculators';

test('Phase 2 Rule 10 branch expansion eligibility & effective-date state machine', () => {
  const regOffice = evaluateBranchRule10Eligibility({
    isRegisteredOffice: true,
    registeredOfficeState: 'Tamil Nadu',
    registeredOfficeDistrict: 'Chennai',
    branchState: 'Tamil Nadu',
    branchDistrict: 'Chennai',
    address: '12 Anna Salai, Chennai',
    existingActiveSameDistrictCount: 0,
    profitableThreeYears: false,
    filingsCurrent: false,
    companyOperatingStatus: 'ACTIVE',
    effectiveFromIso: '2026-12-15',
    businessDateIso: '2026-12-15',
  });
  assert.equal(regOffice.eligible, true);
  assert.equal(regOffice.effectiveState, 'ACTIVE');
  assert.equal(regOffice.rdPermissionRequired, false);

  const newCoBlocked = evaluateBranchRule10Eligibility({
    isRegisteredOffice: false,
    registeredOfficeState: 'Tamil Nadu',
    registeredOfficeDistrict: 'Chennai',
    branchState: 'Tamil Nadu',
    branchDistrict: 'Chennai',
    address: '45 Mount Road, Chennai',
    existingActiveSameDistrictCount: 1,
    profitableThreeYears: false,
    filingsCurrent: true,
    filingRef: 'AOC4-2026',
    companyOperatingStatus: 'ACTIVE',
    effectiveFromIso: '2026-12-15',
    businessDateIso: '2026-12-15',
  });
  assert.equal(newCoBlocked.eligible, false);
  assert.equal(newCoBlocked.effectiveState, 'PLANNED_HELD');
  assert.ok(newCoBlocked.reasons.includes('THREE_YEAR_NET_PROFIT_REQUIRED'));

  const outOfState = evaluateBranchRule10Eligibility({
    isRegisteredOffice: false,
    registeredOfficeState: 'Tamil Nadu',
    registeredOfficeDistrict: 'Chennai',
    branchState: 'Karnataka',
    branchDistrict: 'Bengaluru',
    address: 'MG Road, Bengaluru',
    existingActiveSameDistrictCount: 0,
    profitableThreeYears: true,
    filingsCurrent: true,
    filingRef: 'MGT7-2026',
    companyOperatingStatus: 'ACTIVE',
    effectiveFromIso: '2026-12-15',
    businessDateIso: '2026-12-15',
  });
  assert.equal(outOfState.eligible, false);
  assert.ok(outOfState.reasons.includes('OUT_OF_STATE_BRANCH_PROHIBITED'));

  const fourthSameDistrictNoRd = evaluateBranchRule10Eligibility({
    isRegisteredOffice: false,
    registeredOfficeState: 'Tamil Nadu',
    registeredOfficeDistrict: 'Chennai',
    branchState: 'Tamil Nadu',
    branchDistrict: 'Chennai',
    address: 'Tambaram',
    existingActiveSameDistrictCount: 3,
    profitableThreeYears: true,
    filingsCurrent: true,
    filingRef: 'MGT7-2026',
    companyOperatingStatus: 'ACTIVE',
    effectiveFromIso: '2026-12-15',
    businessDateIso: '2026-12-15',
  });
  assert.equal(fourthSameDistrictNoRd.rdPermissionRequired, true);
  assert.equal(fourthSameDistrictNoRd.eligible, false);
  assert.ok(fourthSameDistrictNoRd.reasons.includes('REGIONAL_DIRECTOR_PERMISSION_REQUIRED'));

  const outOfDistrictFutureApproved = evaluateBranchRule10Eligibility({
    isRegisteredOffice: false,
    registeredOfficeState: 'Tamil Nadu',
    registeredOfficeDistrict: 'Chennai',
    branchState: 'Tamil Nadu',
    branchDistrict: 'Madurai',
    address: 'KK Nagar, Madurai',
    existingActiveSameDistrictCount: 1,
    profitableThreeYears: true,
    filingsCurrent: true,
    filingRef: 'AOC4-2026',
    rdPermissionRef: 'RD-SR-2026-88',
    rdPermissionEvidenceId: 'ev-rd-01',
    companyOperatingStatus: 'ACTIVE',
    effectiveFromIso: '2027-01-10',
    businessDateIso: '2026-12-15',
    intimationDueAtIso: '2026-12-10',
    intimationFiledAtIso: null,
  });
  assert.equal(outOfDistrictFutureApproved.eligible, true);
  assert.equal(outOfDistrictFutureApproved.rdPermissionRequired, true);
  assert.equal(outOfDistrictFutureApproved.effectiveState, 'APPROVED_FUTURE');
  assert.equal(outOfDistrictFutureApproved.intimationOverdue, true);
});

test('Phase 2 branch limit headroom exact boundary & cumulative checks', () => {
  const exactEdge = evaluateBranchLimitHeadroom({
    perTxnCap: '50000.00',
    dailyCumulativeCap: '100000.00',
    alreadyCommittedPaise: BigInt(60000 * 100),
    requestedAmount: '40000.00',
    effectiveFromIso: '2026-12-01',
    businessDateIso: '2026-12-15',
  });
  assert.equal(exactEdge.allowed, true);
  assert.equal(exactEdge.remainingDailyPaise, BigInt(0));

  const overPerTxn = evaluateBranchLimitHeadroom({
    perTxnCap: '50000.00',
    dailyCumulativeCap: '200000.00',
    alreadyCommittedPaise: BigInt(0),
    requestedAmount: '50000.01',
    effectiveFromIso: '2026-12-01',
    businessDateIso: '2026-12-15',
  });
  assert.equal(overPerTxn.allowed, false);
  assert.equal(overPerTxn.reason, 'EXCEEDS_PER_TRANSACTION_LIMIT');

  const overDaily = evaluateBranchLimitHeadroom({
    perTxnCap: '50000.00',
    dailyCumulativeCap: '100000.00',
    alreadyCommittedPaise: BigInt(80000 * 100),
    requestedAmount: '20000.01',
    effectiveFromIso: '2026-12-01',
    businessDateIso: '2026-12-15',
  });
  assert.equal(overDaily.allowed, false);
  assert.equal(overDaily.reason, 'EXCEEDS_DAILY_CUMULATIVE_LIMIT');
});

test('Phase 2 COA role catalogue completeness & class mismatch rejection', () => {
  const completeMappings = REQUIRED_COA_ROLE_CATALOGUE.map((r) => ({
    roleKey: r.roleKey,
    expectedClassType: r.expectedClassType,
    accountClassType: r.expectedClassType,
    accountActive: true,
    approved: true,
    effectiveFromIso: '2026-12-01',
  }));
  const passRes = evaluateCoaRoleCatalogue(completeMappings, '2026-12-15');
  assert.equal(passRes.complete, true);
  assert.equal(passRes.validMappedCount, REQUIRED_COA_ROLE_CATALOGUE.length);

  const tampered = completeMappings.map((m) =>
    m.roleKey === 'bank_account' ? { ...m, accountClassType: 'income' } : m,
  );
  const mismatchRes = evaluateCoaRoleCatalogue(tampered, '2026-12-15');
  assert.equal(mismatchRes.complete, false);
  assert.equal(mismatchRes.mismatchedRoles.length, 1);
  assert.equal(mismatchRes.mismatchedRoles[0].roleKey, 'bank_account');
});

test('Phase 2 opening balance ZERO_BALANCE & OPENING_BALANCES + subledger parity', () => {
  const roles = new Map([
    ['acc-bank', { roleKeys: ['bank_account'], classType: 'asset' }],
    ['acc-loan', { roleKeys: ['loan_receivable'], classType: 'asset' }],
    ['acc-share', { roleKeys: ['share_capital'], classType: 'equity' }],
    ['acc-fd', { roleKeys: ['fd_liability'], classType: 'liability' }],
  ]);

  const zeroOk = validateOpeningBalanceSnapshot({
    mode: 'ZERO_BALANCE',
    lines: [],
    accountRolesById: roles,
    subledger: { memberShareCapital: '0.00', fdLiability: '0.00', rdLiability: '0.00', loanReceivable: '0.00', cashAndBank: '0.00' },
  });
  assert.equal(zeroOk.balanced, true);
  assert.equal(zeroOk.subledgerMatched, true);

  const balancedMatched = validateOpeningBalanceSnapshot({
    mode: 'OPENING_BALANCES',
    lines: [
      { accountId: 'acc-bank', debit: '150.00', credit: '0.00' },
      { accountId: 'acc-loan', debit: '2000.00', credit: '0.00' },
      { accountId: 'acc-share', debit: '0.00', credit: '150.00' },
      { accountId: 'acc-fd', debit: '0.00', credit: '2000.00' },
    ],
    accountRolesById: roles,
    subledger: { memberShareCapital: '150.00', fdLiability: '2000.00', rdLiability: '0.00', loanReceivable: '2000.00', cashAndBank: '150.00' },
  });
  assert.equal(balancedMatched.balanced, true);
  assert.equal(balancedMatched.subledgerMatched, true);

  const subMismatch = validateOpeningBalanceSnapshot({
    mode: 'OPENING_BALANCES',
    lines: [
      { accountId: 'acc-bank', debit: '150.00', credit: '0.00' },
      { accountId: 'acc-share', debit: '0.00', credit: '150.00' },
    ],
    accountRolesById: roles,
    subledger: { memberShareCapital: '160.00', fdLiability: '0.00', rdLiability: '0.00', loanReceivable: '0.00', cashAndBank: '150.00' },
  });
  assert.equal(subMismatch.balanced, true);
  assert.equal(subMismatch.subledgerMatched, false);
  assert.ok(subMismatch.reasons.includes('SUBLEDGER_SHARE_CAPITAL_MISMATCH'));
});

test('Phase 2 Share Terms Rule 7/8 floors & effective window overlap validation', () => {
  const bad = evaluateShareTermsStatutoryAndOverlap({
    nominalValue: '5.00',
    issueFeePerShare: '10.00',
    minimumAge: 16,
    minimumAdmissionShares: 1,
    minimumFdShares: 5,
    minimumRdShares: 0,
    minimumSavingsShares: 0,
    effectiveFromIso: '2026-12-15',
    effectiveToIso: '2026-12-01',
    existingApprovedIntervals: [],
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes('SHARE_NOMINAL_BELOW_RULE7_TEN_RUPEES'));
  assert.ok(bad.reasons.includes('SHARE_ISSUE_FEE_PROHIBITED_RULE7_2'));
  assert.ok(bad.reasons.includes('MINIMUM_AGE_BELOW_RULE8_18'));
  assert.ok(bad.reasons.includes('FD_SHARES_BELOW_STATUTORY_FLOOR'));
  assert.ok(bad.reasons.includes('INVALID_EFFECTIVE_DATE_WINDOW'));

  const overlap = evaluateShareTermsStatutoryAndOverlap({
    nominalValue: '10.00',
    issueFeePerShare: '0.00',
    minimumAge: 18,
    minimumAdmissionShares: 1,
    minimumFdShares: 10,
    minimumRdShares: 1,
    minimumSavingsShares: 1,
    effectiveFromIso: '2026-12-20',
    effectiveToIso: '2027-01-20',
    existingApprovedIntervals: [
      { id: 't1', revisionNumber: 1, effectiveFromIso: '2026-12-01', effectiveToIso: '2026-12-31' },
    ],
  });
  assert.equal(overlap.valid, false);
  assert.ok(overlap.reasons.includes('OVERLAPPING_EFFECTIVE_SHARE_POLICY_WINDOW'));

  const validFuture = evaluateShareTermsStatutoryAndOverlap({
    nominalValue: '10.00',
    issueFeePerShare: '0.00',
    minimumAge: 18,
    minimumAdmissionShares: 1,
    minimumFdShares: 10,
    minimumRdShares: 1,
    minimumSavingsShares: 1,
    effectiveFromIso: '2027-01-01',
    effectiveToIso: null,
    existingApprovedIntervals: [
      { id: 't1', revisionNumber: 1, effectiveFromIso: '2026-12-01', effectiveToIso: '2026-12-31' },
    ],
  });
  assert.equal(validFuture.valid, true);
});

test('Phase 2 readiness separates bank channel, closed cash channel, and locks production', () => {
  const readyBankClosedCash = computePhase2ReadinessProjection({
    businessDateIso: '2026-12-15',
    phase1OverallReadiness: 'READY_FOR_NEXT_PHASE',
    registeredOfficeApproved: true,
    branchCounts: { planned: 1, active: 0, held: 0, servicingOnly: 0, closed: 0 },
    hasApprovedBranchLimits: true,
    activeStaffCount: 3,
    hasMakerAndChecker: true,
    pendingSection05Tasks: 0,
    hasApprovedHouseBank: true,
    coaComplete: true,
    openingSnapshotApproved: true,
    openPeriodMatchesBusinessDate: true,
    hasOpenTellerSession: false,
    pendingSection06Tasks: 0,
    hasApprovedShareTerms: true,
    hasApprovedCapitalCeiling: true,
    capitalExceeded: false,
    pendingSection07Tasks: 0,
  });
  assert.equal(readyBankClosedCash.section05Status, 'PASS');
  assert.equal(readyBankClosedCash.section06BankChannelReady, true);
  assert.equal(readyBankClosedCash.section06CashChannelReady, false);
  assert.equal(readyBankClosedCash.section06Status, 'PASS');
  assert.equal(readyBankClosedCash.section07Status, 'PASS');
  assert.equal(readyBankClosedCash.overallReadiness, 'READY_FOR_NEXT_PHASE');
  assert.ok(readyBankClosedCash.blockers.includes('OPTIONAL_CASH_TELLER_SESSION_CLOSED'));
  assert.equal(readyBankClosedCash.productionFinancialExecution, false);
  assert.equal(readyBankClosedCash.productionAuthorizationStatus, 'NOT_AUTHORIZED');
});

test('grantNidhiFinancialAuthority rejects missing or invalid authorityRole before touching DB (D-002)', async () => {
  const { grantNidhiFinancialAuthority } = await import('../lib/nidhi/authority');
  const prevEnv = {
    DEPLOYMENT_EDITION: process.env.DEPLOYMENT_EDITION,
    NIDHI_ENVIRONMENT: process.env.NIDHI_ENVIRONMENT,
    NIDHI_TENANT_ID: process.env.NIDHI_TENANT_ID,
    NIDHI_ORIGIN: process.env.NIDHI_ORIGIN,
    DATABASE_URL: process.env.DATABASE_URL,
  };
  process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
  process.env.NIDHI_ENVIRONMENT = 'sandbox';
  process.env.NIDHI_TENANT_ID = 'unit-test-tenant';
  process.env.NIDHI_ORIGIN = 'http://127.0.0.1:3100';
  process.env.DATABASE_URL = 'mysql://root:pass@127.0.0.1:3307/nidhi_sandbox_unit';
  try {
    await assert.rejects(
      () =>
        grantNidhiFinancialAuthority(
          { tenantId: 'unit-test-tenant', appType: 'microlending', role: 'superadmin', userId: 'u-admin' },
          { targetUserId: 'u-target', branchId: 'b-ho', reason: 'missing role test' } as unknown as Parameters<typeof grantNidhiFinancialAuthority>[1],
        ),
      /NIDHI_GRANT_ROLE_INVALID/,
    );
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
