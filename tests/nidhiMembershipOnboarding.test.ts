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
import {
  buildShareTransactionLifecycle,
  extractTargetApplicationId,
  selectBestShareWorkflow,
} from '../lib/nidhi/membership/shareLifecyclePolicy';
import {
  buildMemberLifecycle,
  buildMembershipEligibilitySummary,
  calculateApplicantAgeOn,
  evaluateMemberServiceEligibility,
  validateOnboardingDocument,
  type OnboardingPolicy,
} from '../lib/nidhi/membership/onboardingPolicy';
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
  assert.equal(onboardingMembership.safeParse({ acknowledgedTermsId: 'term-1', nominees: [] }).success, true);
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
    assert.equal(onboardingError(locale.nidhi, 'NIDHI_ONBOARDING_FIELDS_REQUIRED'), locale.nidhi.memberOnboarding.invalid);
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

test('Step 5 eligibility summary computes age gates, underage blocks, and INR share values on server', () => {
  const samplePolicy: OnboardingPolicy = {
    id: 'pol-1',
    code: 'SANDBOX-POL-V1',
    digest: 'd'.repeat(64),
    requireAddress: false,
    requireEmail: false,
    requireIntroducer: false,
    allowNominationDeferral: true,
    nomineeAdultAge: 18,
    memberNumberPrefix: 'TRAIN-MEM',
    documents: [{ key: 'identity', types: ['PAN'], required: true }],
    termsId: 'terms-1',
    minimumAge: 18,
    minimumAdmissionShares: 5,
    minimumFdShares: 10,
    minimumRdShares: 15,
    minimumSavingsShares: 2,
    nominalValue: '10.00',
    sharePaymentCondition: 'FULLY_PAID_BANK_SETTLED',
    termsRevision: 2,
    isSyntheticTraining: true,
    shareTermsApprovedAt: '2026-12-12',
  };

  assert.equal(calculateApplicantAgeOn('2008-12-13', '2026-12-13'), 18);
  assert.equal(calculateApplicantAgeOn('2008-12-14', '2026-12-13'), 17);

  const underage = buildMembershipEligibilitySummary({
    birthDate: '2014-05-20',
    asOfDate: '2026-12-13',
    policy: samplePolicy,
    existingQualifyingShares: 2,
    legalRegime: 'NIDHI_RULES_2014',
    shareTermsApprovedAt: '2026-12-12',
  });
  assert.equal(underage.applicantAge, 12);
  assert.equal(underage.minimumAge, 18);
  assert.equal(underage.ageStatus, 'UNDERAGE');
  assert.equal(underage.ageEligible, false);
  assert.equal(underage.membershipSharesRequired, 5);
  assert.equal(underage.existingQualifyingShares, 2);
  assert.equal(underage.additionalRequiredShares, 3);
  assert.equal(underage.admissionSubscriptionAmount, '30.00');
  assert.equal(underage.minimumFdValue, '100.00');
  assert.equal(underage.minimumRdValue, '150.00');
  assert.equal(underage.minimumSavingsShares, 2);
  assert.equal(underage.minimumSavingsValue, '20.00');
  assert.equal(underage.isSyntheticTraining, true);

  const eligible = buildMembershipEligibilitySummary({
    birthDate: '2008-12-13',
    asOfDate: '2026-12-13',
    policy: samplePolicy,
  });
  assert.equal(eligible.applicantAge, 18);
  assert.equal(eligible.ageStatus, 'ELIGIBLE');
  assert.equal(eligible.ageEligible, true);

  const missingDob = buildMembershipEligibilitySummary({
    birthDate: '',
    asOfDate: '2026-12-13',
    policy: samplePolicy,
  });
  assert.equal(missingDob.ageStatus, 'DOB_REQUIRED');
  assert.equal(missingDob.ageEligible, false);
});

test('Member 360 canonical service eligibility enforces shares, nominees, products, and collateral', () => {
  const baseInput = {
    membershipApproved: true,
    currentKyc: true,
    hasOnboardingPolicy: true,
    netShareCount: 0,
    nominalValue: '10.00',
    minimumFdShares: 10,
    minimumRdShares: 10,
    minimumSavingsShares: 2,
    verifiedNomineeCount: 0,
    hasApprovedFdProduct: true,
    hasApprovedRdProduct: true,
    approvedLendingClasses: ['FD_LIEN'],
    hasEligibleFdCollateral: false,
    hasPledgedGoldCollateral: false,
    hasMortgagedPropertyCollateral: false,
    pendingShareApplications: 0,
  };

  const zeroShares = evaluateMemberServiceEligibility(baseInput);
  assert.equal(zeroShares.shares, true);
  assert.equal(zeroShares.fd, false);
  assert.equal(zeroShares.rd, false);
  assert.equal(zeroShares.savings, false);
  assert.equal(zeroShares.lending, false);
  assert.equal(zeroShares.reasons.fd, 'INSUFFICIENT_SHARES');
  assert.equal(zeroShares.reasons.savings, 'INSUFFICIENT_SHARES');
  assert.equal(zeroShares.reasons.lending, 'COLLATERAL_REQUIRED');
  assert.equal(zeroShares.minimumFdValue, '100.00');
  assert.equal(zeroShares.minimumSavingsValue, '20.00');

  const savingsOnlyReady = evaluateMemberServiceEligibility({ ...baseInput, netShareCount: 2 });
  assert.equal(savingsOnlyReady.savings, true);
  assert.equal(savingsOnlyReady.reasons.savings, 'ELIGIBLE');
  assert.equal(savingsOnlyReady.fd, false);
  assert.equal(savingsOnlyReady.reasons.fd, 'INSUFFICIENT_SHARES');

  const missingNominee = evaluateMemberServiceEligibility({ ...baseInput, netShareCount: 10 });
  assert.equal(missingNominee.fd, false);
  assert.equal(missingNominee.reasons.fd, 'NOMINEE_REQUIRED');

  const fdReady = evaluateMemberServiceEligibility({ ...baseInput, netShareCount: 10, verifiedNomineeCount: 1 });
  assert.equal(fdReady.fd, true);
  assert.equal(fdReady.rd, true);
  assert.equal(fdReady.lending, false);
  assert.equal(fdReady.reasons.lending, 'COLLATERAL_REQUIRED');

  const allReady = evaluateMemberServiceEligibility({
    ...baseInput,
    netShareCount: 10,
    verifiedNomineeCount: 1,
    hasEligibleFdCollateral: true,
  });
  assert.equal(allReady.lending, true);
  assert.equal(allReady.reasons.lending, 'ELIGIBLE');
});

test('Persistent 8-stage member lifecycle tracks responsible role, skipped steps, and share fulfillment', () => {
  const waitingMembership = buildMemberLifecycle({
    stage: 'MEMBERSHIP_REVIEW_REQUIRED',
    minimumAdmissionShares: 5,
    hasAdmissionShareApp: false,
    shareFunded: false,
    shareAllotted: false,
    membershipApproved: false,
    netShareCount: 0,
  });
  assert.equal(waitingMembership.responsibleRole, 'CHECKER');
  assert.equal(waitingMembership.pendingActionCode, 'REVIEW_MEMBERSHIP');
  assert.equal(waitingMembership.nextStageCode, 'SHARE_SUBSCRIPTION');
  assert.equal(waitingMembership.steps.find((s) => s.key === 'kyc')?.status, 'DONE');
  assert.equal(waitingMembership.steps.find((s) => s.key === 'membershipReview')?.status, 'CURRENT');

  const zeroShareAdmitted = buildMemberLifecycle({
    stage: 'ADMITTED',
    minimumAdmissionShares: 0,
    hasAdmissionShareApp: false,
    shareFunded: false,
    shareAllotted: false,
    membershipApproved: true,
    netShareCount: 0,
  });
  assert.equal(zeroShareAdmitted.responsibleRole, 'COMPLETED');
  assert.equal(zeroShareAdmitted.steps.find((s) => s.key === 'shareSubscription')?.status, 'SKIPPED');
  assert.equal(zeroShareAdmitted.steps.find((s) => s.key === 'activation')?.status, 'DONE');

  const shareSubPending = buildMemberLifecycle({
    stage: 'SHARE_SUBSCRIPTION_PENDING',
    minimumAdmissionShares: 5,
    hasAdmissionShareApp: false,
    shareFunded: false,
    shareAllotted: false,
    membershipApproved: false,
    netShareCount: 0,
  });
  assert.equal(shareSubPending.responsibleRole, 'MAKER');
  assert.equal(shareSubPending.pendingActionCode, 'REQUEST_ADMISSION_SHARES');
  assert.equal(shareSubPending.steps.find((s) => s.key === 'shareSubscription')?.status, 'CURRENT');
});

test('Persistent 6-stage share transaction lifecycle derives role, next stage, and payment readiness', () => {
  const s1 = buildShareTransactionLifecycle({
    funded: false,
    allotted: false,
    certificateIssued: false,
    subscriptionWorkflowStage: null,
    allotmentWorkflowStage: null,
    hasConfirmedBankCredit: false,
    hasStagedBankCredit: false,
  });
  assert.equal(s1.stage, 'SUBSCRIPTION_SUBMIT_PENDING');
  assert.equal(s1.responsibleRole, 'MAKER');

  const s2 = buildShareTransactionLifecycle({
    funded: false,
    allotted: false,
    certificateIssued: false,
    subscriptionWorkflowStage: 'SUBMITTED',
    allotmentWorkflowStage: null,
    hasConfirmedBankCredit: false,
    hasStagedBankCredit: true,
  });
  assert.equal(s2.stage, 'SUBSCRIPTION_APPROVAL_PENDING');
  assert.equal(s2.responsibleRole, 'CHECKER');
  assert.equal(s2.nextStageCode, 'PAYMENT_RECEIPT');

  const s3 = buildShareTransactionLifecycle({
    funded: false,
    allotted: false,
    certificateIssued: false,
    subscriptionWorkflowStage: 'AUTHORIZED',
    allotmentWorkflowStage: null,
    hasConfirmedBankCredit: false,
    hasStagedBankCredit: true,
  });
  assert.equal(s3.stage, 'PAYMENT_SETTLEMENT_PENDING');
  assert.equal(s3.responsibleRole, 'CHECKER');

  const s4 = buildShareTransactionLifecycle({
    funded: true,
    allotted: false,
    certificateIssued: false,
    subscriptionWorkflowStage: 'EXECUTED',
    allotmentWorkflowStage: null,
    hasConfirmedBankCredit: true,
    hasStagedBankCredit: false,
  });
  assert.equal(s4.stage, 'ALLOTMENT_SUBMIT_PENDING');
  assert.equal(s4.responsibleRole, 'MAKER');

  const s5 = buildShareTransactionLifecycle({
    funded: true,
    allotted: true,
    certificateIssued: true,
    subscriptionWorkflowStage: 'EXECUTED',
    allotmentWorkflowStage: 'EXECUTED',
    hasConfirmedBankCredit: true,
    hasStagedBankCredit: false,
  });
  assert.equal(s5.stage, 'CERTIFICATE_ISSUED');
  assert.equal(s5.responsibleRole, 'COMPLETED');
});

test('Transaction-level share workflow resolution matches payloadJson.applicationId over memberProfileId subjectRef and isolates multi-purchases', () => {
  const memberSubjectRef = 'cmxljscle000fnycr1rco6k4m';
  const app1Id = 'cmxln35os002pnycrge9p0v74';
  const app2Id = 'cmxlapp200010nycr99999999';

  const workflows = [
    {
      id: 'wf_app1_dup_submitted',
      operationKind: 'shareSubscription',
      subjectRef: memberSubjectRef,
      stage: 'SUBMITTED',
      revision: 1,
      updatedAt: '2026-12-13T10:15:00.000Z',
      payloadJson: { kind: 'shareSubscription', businessDate: '2026-12-13', applicationId: app1Id },
    },
    {
      id: 'wf_app1_authorized',
      operationKind: 'shareSubscription',
      subjectRef: memberSubjectRef,
      stage: 'AUTHORIZED',
      revision: 2,
      updatedAt: '2026-12-13T10:05:00.000Z',
      expiresAt: '2027-01-13T00:00:00.000Z',
      payloadJson: { kind: 'shareSubscription', businessDate: '2026-12-13', applicationId: app1Id },
    },
    {
      id: 'wf_app2_submitted',
      operationKind: 'shareSubscription',
      subjectRef: memberSubjectRef,
      stage: 'SUBMITTED',
      revision: 1,
      updatedAt: '2026-12-13T10:20:00.000Z',
      payloadJson: { kind: 'shareSubscription', businessDate: '2026-12-13', applicationId: app2Id },
    },
  ];

  assert.equal(extractTargetApplicationId(workflows[0].payloadJson), app1Id);
  assert.equal(extractTargetApplicationId({ wrong: 'shape' }), null);

  // Even though wf_app1_dup_submitted is newer (10:15 > 10:05) and shares subjectRef=memberId,
  // selectBestShareWorkflow picks wf_app1_authorized for app1 and isolates wf_app2_submitted for app2.
  const resApp1 = selectBestShareWorkflow(workflows, app1Id);
  assert.equal(resApp1.best?.id, 'wf_app1_authorized');
  assert.equal(resApp1.staleCount, 1);
  assert.equal(resApp1.duplicatePending[0]?.id, 'wf_app1_dup_submitted');

  const resApp2 = selectBestShareWorkflow(workflows, app2Id);
  assert.equal(resApp2.best?.id, 'wf_app2_submitted');
  assert.equal(resApp2.staleCount, 0);
  assert.equal(resApp2.allMatches.length, 1);

  // When an app has zero workflows, another app's authorized workflow on the same member NEVER bleeds over.
  const resApp3 = selectBestShareWorkflow(workflows, 'cmxlapp300000nycr00000000');
  assert.equal(resApp3.best, null);
});

test('Member 360 7-service eligibility evaluates individual blockers, blocks overallEligible when any blocked, and permits lendingEntry before collateral', () => {
  const res = evaluateMemberServiceEligibility({
    membershipApproved: true,
    currentKyc: true,
    hasOnboardingPolicy: true,
    netShareCount: 15,
    nominalValue: '10.00',
    minimumFdShares: 10,
    minimumRdShares: 10,
    minimumSavingsShares: 1,
    verifiedNomineeCount: 0,
    unverifiedNomineeCount: 1,
    hasApprovedFdProduct: true,
    hasApprovedRdProduct: true,
    approvedLendingClasses: ['GOLD', 'PROPERTY'],
    hasEligibleFdCollateral: false,
    hasPledgedGoldCollateral: false,
    hasMortgagedPropertyCollateral: false,
    pendingShareApplications: 0,
  });

  assert.equal(res.shares, true);
  assert.equal(res.fd, false);
  assert.equal(res.rd, false);
  assert.equal(res.savings, true);
  assert.equal(res.lending, false);
  assert.equal(res.overallEligible, false);
  assert.equal(res.lendingEntry.canInitiate, true);
  assert.equal(res.services.length, 7);
  const fdSvc = res.services.find((s) => s.key === 'fd');
  assert.equal(fdSvc?.blockingRequirement, 'NOMINEE_REQUIRED');
  assert.equal(fdSvc?.responsibleRole, 'CHECKER');
  const stmtSvc = res.services.find((s) => s.key === 'statements');
  assert.equal(stmtSvc?.eligible, true);
  const collSvc = res.services.find((s) => s.key === 'collections');
  assert.equal(collSvc?.eligible, true);
});

test('buildMemberLifecycle distinguishes 0 admission shares from completed additional share purchase', () => {
  const lc = buildMemberLifecycle({
    stage: 'ADMITTED',
    minimumAdmissionShares: 0,
    hasAdmissionShareApp: false,
    shareFunded: false,
    shareAllotted: false,
    membershipApproved: true,
    netShareCount: 15,
    additionalShareAppsCount: 1,
    additionalAllottedShares: 15,
  });
  assert.equal(lc.shareBreakdown?.admissionSharesRequired, 0);
  assert.equal(lc.shareBreakdown?.additionalAllottedShares, 15);
  assert.equal(lc.steps.find((s) => s.key === 'shareAllotment')?.status, 'DONE');
});
