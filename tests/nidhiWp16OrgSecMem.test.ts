import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  companyLegalRevisionSchema,
  evaluateApprovalRuleVersion,
  evaluateBranchActivationEligibility,
  evaluateBranchAuthorityLimit,
  evaluateOperatingModeAction,
} from '../lib/nidhi/orgGovernance';
import { findMemberDuplicateCandidates } from '../lib/nidhi/membership/duplicateMatch';

test('US-ORG-001..004 & US-SEC-004: Org governance rules, branch eligibility, suspension mode, and fail-closed versioned limits', () => {
  const validLegal = companyLegalRevisionSchema.parse({
    legalName: 'Synthetic Mutual Benefit Nidhi Ltd',
    registrationNumber: 'U65999TN2020PLC000123',
    incorporationDate: '2020-04-15',
    address: '10 Anna Salai, Chennai 600002',
    evidenceHash: 'a'.repeat(64),
  });
  assert.equal(validLegal.registrationNumber, 'U65999TN2020PLC000123');

  const blockedLive = evaluateOperatingModeAction('SANDBOX', 'LIVE_ORIGINATION');
  assert.equal(blockedLive.allowed, false);
  assert.equal(blockedLive.errorCode, 'NIDHI_COMPANY_NOT_LIVE_ACTIVE');

  const suspendedOrigination = evaluateOperatingModeAction('SUSPENDED', 'SANDBOX_DEMO');
  assert.equal(suspendedOrigination.allowed, false);
  assert.equal(suspendedOrigination.errorCode, 'NIDHI_COMPANY_SUSPENDED_NO_NEW_BUSINESS');
  const suspendedServicing = evaluateOperatingModeAction('SUSPENDED', 'SERVICING');
  assert.equal(suspendedServicing.allowed, true);

  const ineligibleBranch = evaluateBranchActivationEligibility({
    companyOperatingStatus: 'SANDBOX',
    profitableThreeYears: false,
    filingsCurrent: true,
    hasPermission: true,
    state: 'Tamil Nadu',
    district: 'Chennai',
    address: '10 Main St',
    evidenceHash: 'b'.repeat(64),
  });
  assert.equal(ineligibleBranch.eligible, false);
  assert.ok(ineligibleBranch.reasons.includes('THREE_YEAR_PROFITABILITY_REQUIRED'));

  const eligibleBranch = evaluateBranchActivationEligibility({
    companyOperatingStatus: 'ACTIVE_SANDBOX_SIM',
    profitableThreeYears: true,
    filingsCurrent: true,
    hasPermission: true,
    state: 'Tamil Nadu',
    district: 'Chennai',
    address: '10 Main St',
    evidenceHash: 'b'.repeat(64),
  });
  assert.equal(eligibleBranch.eligible, true);

  const withinLimit = evaluateBranchAuthorityLimit(
    '10000.00',
    { maxMakerAmount: '25000.00', effectiveFrom: '2026-01-01', approved: true },
    '2026-06-01',
  );
  assert.equal(withinLimit.withinLimit, true);
  assert.equal(withinLimit.routeToApproval, false);

  const overLimit = evaluateBranchAuthorityLimit(
    '30000.00',
    { maxMakerAmount: '25000.00', effectiveFrom: '2026-01-01', approved: true },
    '2026-06-01',
  );
  assert.equal(overLimit.withinLimit, false);
  assert.equal(overLimit.routeToApproval, true);

  const rule = evaluateApprovalRuleVersion(
    [
      {
        version: 'v1',
        action: 'BRANCH_TRANSFER',
        minAmount: '0.00',
        maxAmount: '100000.00',
        scope: 'BRANCH',
        requiredApproverRole: 'nidhi_policy_checker',
      },
    ],
    { action: 'BRANCH_TRANSFER', amount: '50000.00', scope: 'BRANCH' },
  );
  assert.equal(rule.version, 'v1');
  assert.throws(
    () => evaluateApprovalRuleVersion([], { action: 'UNKNOWN_ACTION', amount: '10.00', scope: 'ENTITY' }),
    /NIDHI_APPROVAL_RULE_MISSING/,
  );
});

test('US-MEM-002: Duplicate member screening flags exact PAN/phone and fuzzy name+DOB matches with masking', () => {
  const existing = [
    {
      id: 'cust-1',
      customerCode: 'CIF-001',
      memberNumber: 'NM-001',
      name: 'Ramesh Kumar',
      phone: '9876543210',
      pan: 'ABCDE1234F',
      aadhaarLast4: '4321',
      dateOfBirth: '1988-05-10',
    },
    {
      id: 'cust-2',
      customerCode: 'CIF-002',
      memberNumber: 'NM-002',
      name: 'Sita Devi',
      phone: '9123456780',
      pan: 'ZZZZZ9999Z',
      aadhaarLast4: '9988',
      dateOfBirth: '1991-02-20',
    },
  ];

  const exactPan = findMemberDuplicateCandidates(
    { name: 'R. Kumar', phone: '9000000001', pan: 'abcde1234f', dateOfBirth: '1988-05-10' },
    existing,
  );
  assert.equal(exactPan.length, 1);
  assert.equal(exactPan[0]?.matchType, 'EXACT');
  assert.ok(exactPan[0]?.reasons.includes('EXACT_PAN_MATCH'));
  assert.equal(exactPan[0]?.maskedPhone.includes('987654'), false);
  assert.equal(exactPan[0]?.maskedPhone.endsWith('3210'), true);

  const fuzzyMatch = findMemberDuplicateCandidates(
    { name: 'Ramesh Kumaar', phone: '9000000099', pan: 'OTHER1111A', dateOfBirth: '1988-05-10' },
    existing,
  );
  assert.equal(fuzzyMatch.length, 1);
  assert.equal(fuzzyMatch[0]?.matchType, 'FUZZY');
  assert.ok(fuzzyMatch[0]?.reasons.includes('FUZZY_NAME_MATCH'));
});
