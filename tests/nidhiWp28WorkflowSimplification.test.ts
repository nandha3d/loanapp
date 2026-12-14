import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';
import { kn } from '../i18n/kn';
import { ml } from '../i18n/ml';
import { ta } from '../i18n/ta';
import { te } from '../i18n/te';
import {
  isNidhiCustomerHttpRoute,
  NIDHI_CUSTOMER_WORKFLOWS_API_PATH,
} from '../lib/nidhi/edition';
import { buildVerifiedSourceRegister } from '../lib/nidhi/regulatorySourceCatalogue';
import {
  computeSyntheticFixtureDigest,
  isRepeatedHexPlaceholder,
} from '../lib/nidhi/syntheticFixtureRepair';
import {
  isLegacyKycMissingEvidence,
  validateKycDocumentFormat,
} from '../lib/nidhi/membership/kycRules';
import { summarizeWorkflowChecks, type WorkflowComplianceCheck } from '../lib/nidhi/workflowCompliance';
import { canonicalJsonHash } from '../lib/nidhi/workflowOrchestrator';
import { SCOPED_MODELS } from '../lib/scope';

function makeCheck(
  ruleCode: WorkflowComplianceCheck['ruleCode'],
  status: WorkflowComplianceCheck['status'],
): WorkflowComplianceCheck {
  return {
    checkId: `test-${ruleCode}`,
    ruleCode,
    titleKey: `wp28Rule${ruleCode}`,
    status,
    severity: status === 'FAILED' ? 'HARD' : 'REVIEW',
    sourceType: 'MACHINE',
    sourceRef: 'DEMO-POL-V1',
    observedAt: '2026-12-11T00:00:00.000Z',
    businessDate: '2026-12-11',
    expected: 'Expected',
    observed: 'Observed',
    evidenceIds: [],
    reviewRequired: status !== 'PASSED',
    messageKey: 'wp28CheckPassed',
    remediationPath: '/nidhi/app/compliance',
    policyVersionId: 'pol_1',
    validUntil: '2027-12-31T00:00:00.000Z',
  };
}

test('WP28: summarizeWorkflowChecks derives canonical ruleOutcomes and hard-block flags', () => {
  const ready = summarizeWorkflowChecks([makeCheck('N01', 'PASSED'), makeCheck('N02', 'NOT_APPLICABLE')]);
  assert.equal(ready.hardBlocked, false);
  assert.equal(ready.overallReady, true);
  assert.deepEqual(ready.ruleOutcomes, { N01: 'PASS', N02: 'PASS' });

  const unresolved = summarizeWorkflowChecks([makeCheck('N01', 'PASSED'), makeCheck('N02', 'NEEDS_REVIEW')]);
  assert.equal(unresolved.hardBlocked, false);
  assert.equal(unresolved.overallReady, false);
  assert.deepEqual(unresolved.ruleOutcomes, { N01: 'PASS', N02: 'UNRESOLVED' });

  const blocked = summarizeWorkflowChecks([makeCheck('N01', 'FAILED'), makeCheck('N13', 'MISSING_EVIDENCE')]);
  assert.equal(blocked.hardBlocked, true);
  assert.equal(blocked.overallReady, false);
  assert.deepEqual(blocked.ruleOutcomes, { N01: 'FAIL', N13: 'UNRESOLVED' });
});

test('WP28: canonicalJsonHash is deterministic regardless of key order', () => {
  const a = canonicalJsonHash({ b: 2, a: 1, nested: { y: 'y', x: 'x' } });
  const b = canonicalJsonHash({ nested: { x: 'x', y: 'y' }, a: 1, b: 2 });
  assert.equal(a, b);
  assert.match(a, /^[a-f0-9]{64}$/);
});

test('WP28: regulatory source catalogue has valid official URLs and real fixture digests', () => {
  const sources = buildVerifiedSourceRegister('Nidhi Rules 2014');
  assert.equal(sources.length, 13);
  for (const entry of sources) {
    assert.ok(entry.url.startsWith('https://'));
    assert.ok(!entry.url.includes('example.invalid'));
    assert.ok(!entry.url.includes('nidhi-rules-2022'));
  }
  const digest = computeSyntheticFixtureDigest('DEMO-POL-V1', { versionCode: 'DEMO-POL-V1' });
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, 'a'.repeat(64));
  assert.notEqual(digest, 'b'.repeat(64));
  assert.notEqual(digest, 'c'.repeat(64));
});

test('WP28-COR-01/F01-F05: ordinary customer workflow screens contain zero technical ID/hash/finalize controls or broken URLs', () => {
  const files = [
    'app/nidhi/member/MemberPortalClient.tsx',
    'app/nidhi/app/approvals/CustomerApprovalsClient.tsx',
    'app/nidhi/app/compliance/CustomerComplianceClient.tsx',
    'app/nidhi/app/members/CustomerMembersClient.tsx',
    'app/nidhi/app/members/CustomerMembersKycPanel.tsx',
    'app/nidhi/app/shares/CustomerSharesClient.tsx',
    'app/nidhi/app/shares/CustomerSharesGovernancePanel.tsx',
    'app/nidhi/app/deposits/DepositOverviewPanel.tsx',
    'app/nidhi/app/deposits/DepositSetupWorkspace.tsx',
    'app/nidhi/app/deposits/OpenDepositWizard.tsx',
    'app/nidhi/app/deposits/DepositAccountWorkspace.tsx',
    'app/nidhi/app/deposits/DepositInterestPayoutPanel.tsx',
    'app/nidhi/app/deposits/DepositMaturityClosurePanel.tsx',
    'app/nidhi/app/deposits/DepositReportsMigrationPanel.tsx',
    'app/nidhi/app/deposits/CustomerAccrualCorrections.tsx',
    'app/nidhi/app/deposits/CustomerDepositsClient.tsx',
    'app/nidhi/app/lending/CustomerLendingClient.tsx',
    'components/nidhi/CustomerCollateralCustodyPanel.tsx',
    'app/nidhi/app/collections/CustomerCollectionsClient.tsx',
    'app/nidhi/app/teller/CustomerTellerClient.tsx',
    'app/nidhi/app/accounting/CustomerAccountingClient.tsx',
    'app/nidhi/app/accounting/CustomerManualVoucherPanel.tsx',
    'app/nidhi/app/company/CustomerCompanyClient.tsx',
    'app/nidhi/app/company/CustomerOrgGovernanceTab.tsx',
    'components/nidhi/CustomerBankGovernancePanel.tsx',
    'components/nidhi/CustomerGovernanceOpsPanel.tsx',
    'components/nidhi/workflow/EmbeddedComplianceSubmitter.tsx',
    'components/nidhi/workflow/ComplianceCheckPanel.tsx',
    'components/nidhi/ui/EvidencePicker.tsx',
  ];
  const forbiddenPatterns = [
    /CustomerPolicyDecisionPanel/,
    /name="(requestId|caseId|requestKey|rdKey|xferKey|dRequestKey|childRequestKey|idempotencyKey|batchKey|decisionId|approvalDecisionId|unclaimedDecisionId|liabilityDecisionId|renewalDecisionId|claimantDecisionId|fundingDecisionId|ledgerDecisionId|closureDecisionId|closeDecisionId|reopenDecisionId|evidenceHash|ownershipEvidenceHash|ruleIds|resolutionHash)"/,
    /wp28FinalizeUnlockBtn/,
    /mca\.gov\.in\/nidhi-rules/,
    /'[a-f]'\.repeat\(64\)/,
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.ok(!pattern.test(src), `${file} matched forbidden technical UI pattern ${pattern}`);
    }
  }
  const seedSrc = readFileSync('scripts/seed-nidhi-hosted-demo.ts', 'utf8');
  assert.ok(!/'[a-f]'\.repeat\(64\)/.test(seedSrc), 'seed-nidhi-hosted-demo.ts must not contain repeated-letter placeholder hashes');
  assert.ok(!/mca\.gov\.in\/nidhi-rules/.test(seedSrc), 'seed-nidhi-hosted-demo.ts must not contain broken MCA URL');
});

test('WP28-COR-07: placeholder repeated-letter hex detector identifies legacy synthetic digests', () => {
  assert.equal(isRepeatedHexPlaceholder('a'.repeat(64)), true);
  assert.equal(isRepeatedHexPlaceholder('f'.repeat(64)), true);
  assert.equal(isRepeatedHexPlaceholder(computeSyntheticFixtureDigest('DEMO-POL-V1', { ok: true })), false);
});

test('WP28: workflow route and model are registered in edition allowlist and SCOPED_MODELS', () => {
  assert.ok(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, 'GET'));
  assert.ok(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, 'POST'));
  assert.ok(SCOPED_MODELS.includes('NidhiWorkflowRequest'));
});

test('WP28: all 6 locales define WP28 workflow and compliance keys', () => {
  const keys = [
    'wp28ComplianceTitle',
    'wp28SubmitForReviewBtn',
    'wp28FinalizeUnlockBtn',
    'wp28UploadEvidenceLabel',
    'wp28InboxMyTasks',
    'wp28InboxAwaitingReview',
    'wp28RuleN01',
    'wp28RuleN13',
    'wp28UnknownLegacyActor',
    'wp28CaCsUnavailableNotice',
    'wp28RegSourceRegisterLabel',
    'wp28ExecuteApprovedBtn',
    'wp28OpenAttachedDocBtn',
    'wp28ReturnReasonRequired',
    'wp28OpSanctionLoan',
    'wp28OpOpenDeposit',
    'wp28OpAdmitMember',
  ] as const;
  const locales = [en, ta, hi, te, kn, ml];
  for (const loc of locales) {
    for (const key of keys) {
      assert.ok(typeof loc.nidhi[key] === 'string' && loc.nidhi[key].length > 0, `Missing ${key}`);
    }
  }
});

test('KYC: rejects arbitrary document numbers, expired documents, and flags legacy missing evidence', () => {
  assert.throws(
    () => validateKycDocumentFormat({ documentType: 'PAN', documentNumber: '1234' }),
    /NIDHI_KYC_DOC_FORMAT_INVALID/,
  );
  assert.throws(
    () => validateKycDocumentFormat({ documentType: 'AADHAAR', documentNumber: 'ABC' }),
    /NIDHI_KYC_DOC_FORMAT_INVALID/,
  );
  assert.throws(
    () => validateKycDocumentFormat({
      documentType: 'PASSPORT',
      documentNumber: 'A1234567',
      expiryDate: '2020-01-01',
      asOfDate: '2026-12-12',
    }),
    /NIDHI_KYC_DOC_EXPIRED/,
  );
  const pan = validateKycDocumentFormat({ documentType: 'PAN', documentNumber: 'abcde1234f' });
  assert.equal(pan.normalizedNumber, 'ABCDE1234F');
  assert.equal(isLegacyKycMissingEvidence('verified', 0), true);
  assert.equal(isLegacyKycMissingEvidence('verified', 1), false);
});
