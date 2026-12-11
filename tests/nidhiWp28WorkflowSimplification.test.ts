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
import {
  buildVerifiedSourceRegister,
  computeSyntheticFixtureDigest,
} from '../lib/nidhi/regulatorySourceCatalogue';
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
  const ready = summarizeWorkflowChecks([makeCheck('N01', 'PASSED'), makeCheck('N02', 'NEEDS_REVIEW')]);
  assert.equal(ready.hardBlocked, false);
  assert.equal(ready.overallReady, true);
  assert.deepEqual(ready.ruleOutcomes, { N01: 'PASS', N02: 'UNRESOLVED' });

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

test('WP28: ordinary customer workflow forms contain no manual evidenceHash inputs or placeholder hashes', () => {
  const files = [
    'components/nidhi/CustomerPolicyDecisionPanel.tsx',
    'app/nidhi/app/members/CustomerMembersClient.tsx',
    'app/nidhi/app/shares/CustomerSharesClient.tsx',
    'app/nidhi/app/shares/CustomerSharesGovernancePanel.tsx',
    'app/nidhi/app/deposits/CustomerDepositProducts.tsx',
    'app/nidhi/app/deposits/CustomerDepositLifecyclePanel.tsx',
    'app/nidhi/app/deposits/CustomerDepositsClient.tsx',
    'app/nidhi/app/lending/CustomerLendingClient.tsx',
    'components/nidhi/CustomerCollateralCustodyPanel.tsx',
    'app/nidhi/app/accounting/CustomerManualVoucherPanel.tsx',
    'components/nidhi/CustomerBankGovernancePanel.tsx',
    'components/nidhi/CustomerGovernanceOpsPanel.tsx',
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!src.includes('name="evidenceHash"'), `${file} still has manual name="evidenceHash" input`);
    assert.ok(!src.includes('name="ownershipEvidenceHash"'), `${file} still has manual ownershipEvidenceHash input`);
    assert.ok(!src.includes("'a'.repeat(64)"), `${file} still has 'a'.repeat(64) placeholder`);
    assert.ok(!src.includes("'b'.repeat(64)"), `${file} still has 'b'.repeat(64) placeholder`);
  }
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
  ] as const;
  const locales = [en, ta, hi, te, kn, ml];
  for (const loc of locales) {
    for (const key of keys) {
      assert.ok(typeof loc.nidhi[key] === 'string' && loc.nidhi[key].length > 0, `Missing ${key}`);
    }
  }
});
