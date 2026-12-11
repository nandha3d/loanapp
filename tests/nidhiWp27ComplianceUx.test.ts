import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildNidhiComplianceSnapshot } from '../lib/nidhi/reports';
import { en } from '../i18n/en';
import { ta } from '../i18n/ta';
import { hi } from '../i18n/hi';
import { te } from '../i18n/te';
import { kn } from '../i18n/kn';
import { ml } from '../i18n/ml';

const LOCALES = { en, ta, hi, te, kn, ml } as const;

const ALL_REVIEW_REASON_CODES = [
  'AUTHORITATIVE_FINANCIAL_FACTS_REQUIRED',
  'MISSING_SIGNED_CA_INPUTS',
  'MISSING_RESERVE_REFERENCE_BALANCE',
  'MISSING_APPROVED_WORKING_DAY',
  'INVALID_APPROVED_WORKING_DAY',
  'POLICY_VERSION_NOT_APPROVED',
  'MISSING_RESERVE_REFERENCE_DATE',
  'STALE_RESERVE_REFERENCE_SNAPSHOT',
  'RULE_14_REFERENCE_DATE_MISMATCH',
  'BELOW_MINIMUM_PAID_UP_EQUITY',
  'BELOW_MINIMUM_NOF',
  'DEPOSIT_CAP_EXCEEDED',
  'RULE_14_RESERVE_SHORTFALL',
  'BELOW_200_MEMBER_THRESHOLD',
] as const;

test('WP27: every compliance review reason code has plain-language copy across all 6 locales', () => {
  for (const [locale, dict] of Object.entries(LOCALES)) {
    const labels = dict.nidhi.policyReviewReasonLabels as Record<string, string>;
    for (const code of ALL_REVIEW_REASON_CODES) {
      assert.ok(typeof labels[code] === 'string' && labels[code].trim().length > 10, `Missing ${code} in ${locale}`);
    }
    const rules = dict.nidhi.customerPolicyRuleNames as Record<string, string>;
    for (let i = 1; i <= 13; i++) {
      const ruleId = `N${String(i).padStart(2, '0')}`;
      assert.ok(typeof rules[ruleId] === 'string' && rules[ruleId].trim().length > 3, `Missing ${ruleId} in ${locale}`);
    }
  }
});

test('WP27: compliance snapshot failure reasons map 100% to localized explanations', () => {
  const snapshot = buildNidhiComplianceSnapshot({
    asOfDate: '2026-12-11',
    memberCount: 5,
    paidUpEquityShareCapital: '100000.00',
    netOwnedFunds: '200000.00',
    currentDepositsOutstanding: '5000000.00',
    eligibleUnencumberedReserve: '1000.00',
    reserveReferenceDate: '2025-01-01',
    referenceDepositsOutstanding: '5000000.00',
    approvedReserveReferenceDate: '2025-01-01',
    npaGrossAmount: '0.00',
    npaProvisionHeld: '0.00',
    signedCaInputsPresent: false,
    policyVersionStatus: 'draft',
    policyVersionCode: 'UNAPPROVED',
  });
  assert.equal(snapshot.overallStatus, 'REVIEW_REQUIRED');
  const enLabels = en.nidhi.policyReviewReasonLabels as Record<string, string>;
  for (const code of snapshot.reviewReasons) {
    assert.ok(enLabels[code], `Unmapped compliance warning code: ${code}`);
  }
});

test('WP27: compliance page removes duplicate heading and wires drawers, rejection, and exports', () => {
  const pageSrc = readFileSync(join(process.cwd(), 'app/nidhi/app/compliance/page.tsx'), 'utf8');
  const clientSrc = readFileSync(join(process.cwd(), 'app/nidhi/app/compliance/CustomerComplianceClient.tsx'), 'utf8');
  assert.ok(!pageSrc.includes('<h1>'), 'page.tsx must not render duplicate <h1>');
  assert.ok(clientSrc.includes('as="h1"'), 'CustomerComplianceClient must render single PageHeader as="h1"');
  assert.ok(clientSrc.includes('checkerReviewConfirmed'), 'Checker must confirm review before approval');
  assert.ok(clientSrc.includes("command: 'rejectPolicyVersion'"), 'Checker must be able to reject policy version with reason');
  assert.ok(clientSrc.includes('POLICY_VERSIONS_REGISTER'), 'Policy versions CSV export must be wired');
  assert.ok(clientSrc.includes('POLICY_DECISIONS_REGISTER'), 'Policy decisions CSV export must be wired');
});
