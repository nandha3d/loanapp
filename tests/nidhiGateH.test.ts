import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIDHI_REPORT_CATALOGUE,
  computeRule14ReferenceDate,
  buildNidhiComplianceSnapshot,
  buildNidhiManagementSummary,
  buildNdh3Workpaper,
} from '@/lib/nidhi/reports';
import {
  computeCanonicalPayloadHash,
  evaluateApprovalAction,
  buildBulkApprovalBatch,
  buildExceptionCentreQueue,
  buildDirectorWorkspaceSummary,
} from '@/lib/nidhi/approvals';
import { isNidhiSandboxRoute } from '@/lib/nidhi/edition';

test('Compliance snapshot never returns fake green on missing/stale evidence and separates loan due from RD planned', () => {
  assert.ok(NIDHI_REPORT_CATALOGUE.some((r) => r.code === 'NDH_3_HALF_YEARLY_WORKPAPER'));

  assert.equal(computeRule14ReferenceDate('2026-12-04'), '2026-10-31');

  const incomplete = buildNidhiComplianceSnapshot({
    asOfDate: '2026-12-04',
    memberCount: 250,
    paidUpEquityShareCapital: '500000.00', // below 10L minimum
    netOwnedFunds: '1500000.00', // below 20L minimum
    currentDepositsOutstanding: '10000000.00',
    eligibleUnencumberedReserve: '1200000.00',
    reserveReferenceDate: '2026-09-30', // stale vs 2026-10-31
    npaGrossAmount: '50000.00',
    npaProvisionHeld: '10000.00',
    signedCaInputsPresent: false,
    policyVersionStatus: 'approved',
    policyVersionCode: 'POL-2026-V1',
  });
  assert.equal(incomplete.overallStatus, 'REVIEW_REQUIRED');
  assert.ok(incomplete.reviewReasons.includes('MISSING_SIGNED_CA_INPUTS'));
  assert.ok(incomplete.reviewReasons.includes('STALE_RESERVE_REFERENCE_SNAPSHOT'));
  assert.ok(incomplete.reviewReasons.includes('BELOW_MINIMUM_PAID_UP_EQUITY'));
  assert.ok(incomplete.reviewReasons.includes('BELOW_MINIMUM_NOF'));

  const compliant = buildNidhiComplianceSnapshot({
    asOfDate: '2026-12-04',
    memberCount: 250,
    paidUpEquityShareCapital: '2000000.00',
    netOwnedFunds: '2500000.00',
    currentDepositsOutstanding: '10000000.00',
    eligibleUnencumberedReserve: '1200000.00',
    reserveReferenceDate: '2026-10-31',
    approvedReserveReferenceDate: '2026-10-31',
    referenceDepositsOutstanding: '9000000.00',
    npaGrossAmount: '50000.00',
    npaProvisionHeld: '10000.00',
    signedCaInputsPresent: true,
    policyVersionStatus: 'approved',
    policyVersionCode: 'POL-2026-V1',
  });
  assert.equal(compliant.overallStatus, 'COMPLIANT');
  assert.equal(compliant.metrics.depositCap, '50000000.00');
  assert.equal(compliant.metrics.remainingDepositCapacity, '40000000.00');
  assert.equal(compliant.metrics.requiredRule14Reserve, '900000.00');
  assert.equal(compliant.metrics.reserveShortfall, '0.00');

  // Branch staff denied company scope
  assert.throws(
    () =>
      buildNidhiManagementSummary({
        requestedScope: 'company',
        isCompanyAuthorized: false,
        branches: [],
      }),
    /NIDHI_COMPANY_SCOPE_FORBIDDEN/,
  );

  const consolidated = buildNidhiManagementSummary({
    requestedScope: 'company',
    isCompanyAuthorized: true,
    branches: [
      {
        branchId: 'b1',
        asOfTimestamp: '2026-12-04T10:00:00Z',
        activeMembers: 120,
        fdPrincipalOutstanding: '500000.00',
        rdPrincipalOutstanding: '200000.00',
        accruedInterestPayable: '15000.00',
        loanPrincipalOutstanding: '400000.00',
        loanOverdueAmount: '12000.00',
        rdPlannedContributionsDue: '8000.00',
        cashHandoverPending: '5000.00',
        reconciliationExceptions: 1,
      },
      {
        branchId: 'b2',
        asOfTimestamp: '2026-12-04T10:00:00Z',
        activeMembers: 130,
        fdPrincipalOutstanding: '600000.00',
        rdPrincipalOutstanding: '300000.00',
        accruedInterestPayable: '20000.00',
        loanPrincipalOutstanding: '500000.00',
        loanOverdueAmount: '18000.00',
        rdPlannedContributionsDue: '12000.00',
        cashHandoverPending: '0.00',
        reconciliationExceptions: 0,
      },
    ],
  });
  assert.equal(consolidated.activeMembers, 250);
  assert.equal(consolidated.receivables.loanOverdueAmount, '30000.00');
  assert.equal(consolidated.receivables.rdPlannedContributionsDue, '20000.00');

  const ndh3 = buildNdh3Workpaper({
    halfYearEndDate: '2026-09-30',
    dueDate: '2026-10-30',
    companyName: 'NidhiCore Finance Ltd',
    cin: 'U65999TN2026PLC000001',
    snapshot: compliant,
    csReviewerId: 'cs-1',
  });
  assert.equal(ndh3.filingClaim, 'WORKPAPER_ONLY_REQUIRES_CS_FILING');
  assert.equal(ndh3.verifiedByCs, true);
});

test('Approval engine blocks self-approval, read-only approvers, revoked roles, and post-edit hash drift', () => {
  const payload = { loanId: 'l1', principal: '80000.00', rate: '14.75' };
  const payloadHash = computeCanonicalPayloadHash(payload);
  const baseReq = {
    id: 'apr-1',
    tenantId: 't1',
    branchId: 'b1',
    resourceType: 'LOAN_SANCTION' as const,
    resourceId: 'l1',
    makerId: 'user-maker',
    payloadHash,
    policyVersionCode: 'POL-2026-V1',
    status: 'PENDING' as const,
  };

  assert.throws(
    () =>
      evaluateApprovalAction({
        request: baseReq,
        checkerId: 'user-maker',
        checkerRole: 'BRANCH_MANAGER',
        action: 'APPROVE',
        currentPayload: payload,
      }),
    /NIDHI_SELF_APPROVAL_PROHIBITED/,
  );

  assert.throws(
    () =>
      evaluateApprovalAction({
        request: baseReq,
        checkerId: 'user-auditor',
        checkerRole: 'READ_ONLY',
        action: 'APPROVE',
        currentPayload: payload,
      }),
    /NIDHI_READ_ONLY_ROLE_CANNOT_APPROVE/,
  );

  assert.throws(
    () =>
      evaluateApprovalAction({
        request: baseReq,
        checkerId: 'user-checker',
        checkerRole: 'BRANCH_MANAGER',
        checkerRoleRevoked: true,
        action: 'APPROVE',
        currentPayload: payload,
      }),
    /NIDHI_CHECKER_ROLE_REVOKED/,
  );

  assert.throws(
    () =>
      evaluateApprovalAction({
        request: baseReq,
        checkerId: 'user-checker',
        checkerRole: 'BRANCH_MANAGER',
        action: 'APPROVE',
        currentPayload: { ...payload, principal: '90000.00' },
      }),
    /NIDHI_STALE_APPROVAL_PAYLOAD_MODIFIED/,
  );

  const approved = evaluateApprovalAction({
    request: baseReq,
    checkerId: 'user-checker',
    checkerRole: 'BRANCH_MANAGER',
    action: 'APPROVE',
    currentPayload: payload,
  });
  assert.equal(approved.nextStatus, 'APPROVED');
  assert.equal(approved.verifiedPayloadHash, payloadHash);
});

test('Bulk batch hashing, exception dedup, director workspace data-quality, and Gate H routes work cleanly', () => {
  const batch = buildBulkApprovalBatch([
    { id: 'apr-1', resourceType: 'LOAN_SANCTION', amount: '80000.00', payloadHash: 'a'.repeat(64) },
    { id: 'apr-2', resourceType: 'CASH_VARIANCE', amount: '-500.00', payloadHash: 'b'.repeat(64) },
  ]);
  assert.equal(batch.itemCount, 2);
  assert.equal(batch.batchHash.length, 64);

  const queue = buildExceptionCentreQueue([
    {
      sourceEventId: 'ev-1',
      category: 'CASH_VARIANCE',
      branchId: 'b1',
      owner: 'teller-1',
      ageDays: 1,
      severity: 'CRITICAL',
      nextAction: 'Recount drawer & supervisor signoff',
      amount: '-500.00',
    },
    {
      sourceEventId: 'ev-1',
      category: 'CASH_VARIANCE',
      branchId: 'b1',
      owner: 'teller-1',
      ageDays: 1,
      severity: 'CRITICAL',
      nextAction: 'Duplicate event should dedup',
    },
  ]);
  assert.equal(queue.totalExceptions, 1);
  assert.equal(queue.criticalCount, 1);

  const director = buildDirectorWorkspaceSummary({
    asOfDate: '2026-12-04',
    auditedValuesDate: null,
    auditedNetOwnedFunds: null,
    currentUnauditedDeposits: '10000000.00',
    currentUnauditedLoans: '5000000.00',
    pendingApprovalsCount: 3,
    exceptionsCount: 1,
  });
  assert.equal(director.readOnlyByDefault, true);
  assert.equal(director.canApproveFinancials, false);
  assert.equal(director.dataQuality, 'STALE_OR_INCOMPLETE');

  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/compliance/snapshot', 'POST'), true);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/approvals/evaluate', 'POST'), true);
});
