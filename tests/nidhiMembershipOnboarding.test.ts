import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';
import { kn } from '../i18n/kn';
import { ml } from '../i18n/ml';
import { ta } from '../i18n/ta';
import { te } from '../i18n/te';
import {
  caseDocumentHref,
  documentLabel,
  duplicateLabel,
  membersHref,
  onboardingError,
  stageLabel,
} from '../app/nidhi/app/members/onboardingUi';
import { validateOnboardingDocument } from '../lib/nidhi/membership/onboardingPolicy';
import {
  onboardingCommand,
  onboardingContact,
  onboardingMembership,
  onboardingPersonal,
  onboardingPolicyDefinition,
  onboardingUpload,
} from '../lib/nidhi/membership/onboardingContract';
import { isNidhiCustomerHttpRoute, NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_MEMBERS_PATH } from '../lib/nidhi/edition';
import { SCOPED_MODELS } from '../lib/scope';

test('MEM-AC-09,12: validateOnboardingDocument enforces conditional expiry and strict format rules', () => {
  assert.equal(validateOnboardingDocument('PAN', ' trngp 3841x ', null), 'TRNGP3841X');
  assert.equal(validateOnboardingDocument('AADHAAR_LAST4', '1234', null), '1234');
  assert.equal(validateOnboardingDocument('ADDRESS_PROOF', '', null), '');
  assert.equal(validateOnboardingDocument('PASSPORT', 'P1234567', '2035-01-15'), 'P1234567');

  assert.throws(() => validateOnboardingDocument('PAN', 'INVALID', null), /NIDHI_KYC_DOC_FORMAT_INVALID/);
  assert.throws(() => validateOnboardingDocument('PAN', 'TRNGP3841X', '2035-01-15'), /NIDHI_KYC_DOC_FORMAT_INVALID/);
  assert.throws(() => validateOnboardingDocument('AADHAAR_LAST4', '123456789012', null), /NIDHI_KYC_DOC_FORMAT_INVALID/);
  assert.throws(() => validateOnboardingDocument('ADDRESS_PROOF', 'ADDR123', null), /NIDHI_KYC_DOC_FORMAT_INVALID/);
  assert.throws(() => validateOnboardingDocument('PASSPORT', 'P1234567', null), /NIDHI_KYC_DOC_EXPIRY_REQUIRED/);
  assert.throws(() => validateOnboardingDocument('PASSPORT', 'P1234567', '2020-01-01'), /NIDHI_KYC_DOC_EXPIRED/);
});

test('MEM-AC-05,08,26: Zod onboarding contracts validate fields and reject injected Checker overrides', () => {
  assert.equal(onboardingPersonal.safeParse({ name: 'Training Juniper', birthDate: '1990-05-20', applicantType: 'individual' }).success, true);
  assert.equal(onboardingPersonal.safeParse({ name: 'A', birthDate: 'bad-date', applicantType: 'individual' }).success, false);

  assert.equal(onboardingContact.safeParse({ phone: '9999013841', email: '', address: '', city: '', region: '', postalCode: '', correspondence: '' }).success, true);
  assert.equal(onboardingContact.safeParse({ phone: '123', email: 'not-an-email', address: '', city: '', region: '', postalCode: '', correspondence: '' }).success, false);

  assert.equal(onboardingMembership.safeParse({ acknowledgedTermsId: 'term-1', nominationDeclinedReason: 'Deferred', nominees: [] }).success, true);
  assert.equal(onboardingMembership.safeParse({
    acknowledgedTermsId: 'term-1',
    nominees: [{ name: 'Training Olive', birthDate: '1993-04-07', relation: 'spouse', sharePct: '100' }],
  }).success, true);

  assert.equal(onboardingPolicyDefinition.safeParse({
    requireAddress: false,
    requireEmail: false,
    requireIntroducer: false,
    allowNominationDeferral: true,
    nomineeAdultAge: 18,
    memberNumberPrefix: 'TRAIN-MEM',
    documents: [{ key: 'identity', types: ['PAN', 'PASSPORT'], required: true }],
  }).success, true);

  // Strict Checker reviewKyc contract forbids extra identity replacement attributes
  const reviewWithExtraField = onboardingCommand.safeParse({
    command: 'reviewKyc',
    key: randomUUID(),
    caseId: 'case-1',
    revisionId: 'rev-1',
    version: 3,
    outcome: 'verify',
    remarks: 'Checked against evidence',
    attestations: [{ documentId: 'doc-1', evidenceId: 'ev-1', matchedReference: true }],
    affected: [],
    documentNumber: 'REPLACEMENT_FORBIDDEN',
  });
  assert.equal(reviewWithExtraField.success, false);

  const validUpload = onboardingUpload.safeParse({
    key: randomUUID(),
    caseId: 'case-1',
    version: 1,
    requirement: 'identity',
    type: 'PAN',
    reference: 'TRNGP3841X',
    expiresOn: '',
  });
  assert.equal(validUpload.success, true);
});

test('MEM-AC-49,50: all 6 locales define complete memberOnboarding parity and UI helpers localize errors/stages', () => {
  const locales = [
    ['en', en],
    ['ta', ta],
    ['hi', hi],
    ['te', te],
    ['kn', kn],
    ['ml', ml],
  ] as const;
  const baseKeys = Object.keys(en.nidhi.memberOnboarding).sort();
  assert.ok(baseKeys.length >= 90);

  for (const [code, locale] of locales) {
    assert.deepEqual(
      Object.keys(locale.nidhi.memberOnboarding).sort(),
      baseKeys,
      `Locale ${code} memberOnboarding keys differ from en`,
    );
    assert.equal(typeof stageLabel(locale.nidhi, 'KYC_REVIEW_REQUIRED'), 'string');
    assert.ok(stageLabel(locale.nidhi, 'KYC_REVIEW_REQUIRED').length > 0);
    assert.equal(typeof documentLabel(locale.nidhi, 'PAN'), 'string');
    assert.equal(typeof duplicateLabel(locale.nidhi, 'BLOCKED'), 'string');
    assert.equal(typeof onboardingError(locale.nidhi, 'NIDHI_ONBOARDING_STALE'), 'string');
    assert.equal(onboardingError(locale.nidhi, 'NIDHI_MEMBER_AGE'), locale.nidhi.memberOnboarding.ageError);
  }

  assert.equal(
    membersHref('lang=en&branch=br-1', { view: 'case', caseId: 'c-1' }),
    `${NIDHI_CUSTOMER_MEMBERS_PATH}?lang=en&branch=br-1&view=case&caseId=c-1`,
  );
  assert.equal(
    caseDocumentHref('br-1', 'c-1', 'rev-1', 'doc-1', true),
    `${NIDHI_CUSTOMER_MEMBERS_API_PATH}?onboarding=1&branch=br-1&caseId=c-1&revisionId=rev-1&documentId=doc-1&download=1`,
  );
});

test('MEM-AC-13,49 & AGENTS UI rules: theme variables, 44px touch targets, zero left-border stripes, scoped models & routes', () => {
  const css = readFileSync(join(process.cwd(), 'app', 'nidhi', 'app', 'members', 'membership.css'), 'utf8');
  assert.match(css, /var\(--primary-dark\)/);
  assert.match(css, /var\(--primary-tint\)/);
  assert.match(css, /var\(--surface-border\)/);
  assert.match(css, /min-height:\s*44px/);
  assert.equal(/border-left|border-inline-start\s*:\s*[345]px/i.test(css), false);
  assert.equal(/#[0-9a-fA-F]{3,8}/.test(css), false);

  const memberUiFiles = [
    'OnboardingDirectory.tsx',
    'OnboardingCase.tsx',
    'MemberWorkspace.tsx',
    'OnboardingActions.tsx',
    'page.tsx',
  ];
  for (const name of memberUiFiles) {
    const src = readFileSync(join(process.cwd(), 'app', 'nidhi', 'app', 'members', name), 'utf8');
    assert.equal(/evidenceHash|decisionId/i.test(src), false, `${name} must not expose technical hashes/decision IDs`);
  }

  assert.ok(SCOPED_MODELS.includes('NidhiOnboardingCase'));
  assert.equal(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_MEMBERS_PATH, 'GET'), true);
  assert.equal(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_MEMBERS_API_PATH, 'POST'), true);

  const migrationSql = readFileSync(
    join(process.cwd(), 'prisma', 'migrations', '20261212130000_nidhi_membership_onboarding', 'migration.sql'),
    'utf8',
  );
  for (const table of [
    'nidhi_onboarding_cases',
    'nidhi_onboarding_revisions',
    'nidhi_onboarding_documents',
    'nidhi_onboarding_screenings',
    'nidhi_onboarding_events',
  ]) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE \\\`${table}\\\``));
  }
  assert.match(migrationSql, /nidhi_onboarding_event_no_update/);
});
