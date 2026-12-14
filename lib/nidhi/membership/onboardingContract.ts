import { z } from 'zod';
import { onboardingSteps } from './onboardingSteps';

const nidhiReference = z.string().trim().regex(/^[a-z0-9][a-z0-9_.-]{0,127}$/);

export const NIDHI_ONBOARDING_FLAG = 'nidhi_membership_onboarding';
export const NIDHI_ONBOARDING_POLICY_PREFIX = 'nidhi_membership_kyc:';

export const SHARE_PAYMENT_CONDITIONS = [
  'NONE_AT_ADMISSION',
  'FULLY_PAID_BANK_SETTLED',
  'FULLY_PAID_BEFORE_SERVICE',
] as const;
export type SharePaymentCondition = (typeof SHARE_PAYMENT_CONDITIONS)[number];

const text = (maximum: number) => z.string().trim().max(maximum);
const date = z.union([z.literal(''), z.iso.date()]);
export const onboardingPersonal = z.object({
  name: text(120),
  birthDate: date,
  applicantType: z.literal('individual'),
}).strict();

export const onboardingContact = z.object({
  phone: text(20).transform((value) => value.replace(/[ +()-]/g, ''))
    .refine((value) => value === '' || /^\d{10,15}$/.test(value)),
  email: z.union([z.literal(''), z.email().max(191)]),
  address: text(255),
  city: text(100),
  region: text(100),
  postalCode: z.union([z.literal(''), z.string().regex(/^[1-9]\d{5}$/)]),
  correspondence: text(255),
}).strict();

export const nomineeIdentityType = z.enum(['PAN', 'AADHAAR_LAST4', 'PASSPORT', 'DRIVING_LICENSE', 'VOTER_ID']);

export const onboardingNominee = z.object({
  name: text(120).pipe(z.string().min(2)),
  relation: nidhiReference,
  birthDate: z.iso.date(),
  guardian: text(120).optional(),
  sharePct: z.string().regex(/^\d{1,3}(?:\.\d{1,2})?$/),
  phone: text(20).optional(),
  email: z.union([z.literal(''), z.email().max(191)]).optional(),
  address: text(255).optional(),
  identityType: nomineeIdentityType.optional(),
  identityRef: text(40).optional(),
  guardianRelation: text(64).optional(),
  guardianPhone: text(20).optional(),
  guardianIdentityType: nomineeIdentityType.optional(),
  guardianIdentityRef: text(40).optional(),
}).strict();

export const onboardingMembership = z.object({
  nominees: z.array(onboardingNominee).max(100).optional(),
  acknowledgedTermsId: nidhiReference.optional(),
  introducerId: nidhiReference.optional(),
  nominationDeclinedReason: text(300).optional(),
}).strict();

export const onboardingDraft = z.object({
  personal: onboardingPersonal.optional(),
  contact: onboardingContact.optional(),
  membership: onboardingMembership.optional(),
}).strict();

export const documentType = z.enum(['PAN', 'PASSPORT', 'ADDRESS_PROOF', 'AADHAAR_LAST4', 'DRIVING_LICENSE', 'VOTER_ID']);
export const requirementKey = z.enum(['identity', 'tax', 'address', 'supporting']);
export const onboardingPolicyDefinition = z.object({
  requireAddress: z.boolean(),
  requireEmail: z.boolean(),
  requireIntroducer: z.boolean(),
  allowNominationDeferral: z.boolean(),
  nomineeAdultAge: z.number().int().min(1).max(120).optional(),
  memberNumberPrefix: z.string().regex(/^[A-Z][A-Z0-9-]{0,14}$/),
  documents: z.array(z.object({
    key: requirementKey,
    types: z.array(documentType).min(1),
    required: z.boolean(),
  }).strict()).min(1),
}).strict().refine(({ documents }) =>
  new Set(documents.map(({ key }) => key)).size === documents.length &&
  documents.some(({ key, required }) => key === 'identity' && required) &&
  documents.every(({ key, types }) =>
    key === 'address' ? types.every((type) => type === 'ADDRESS_PROOF') : !types.includes('ADDRESS_PROOF')),
);

export type OnboardingDraft = z.infer<typeof onboardingDraft>;
export type OnboardingDocumentType = z.infer<typeof documentType>;
export const onboardingStages = [
  'DRAFT', 'RETURNED', 'DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED',
  'KYC_COMPLETE', 'MEMBERSHIP_REVIEW_REQUIRED',
  'SHARE_SUBSCRIPTION_PENDING', 'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING',
  'ADMITTED', 'REJECTED', 'CANCELLED',
] as const;
export const terminalStages = ['ADMITTED', 'REJECTED', 'CANCELLED'];
export const reviewStages = [
  'DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED', 'MEMBERSHIP_REVIEW_REQUIRED',
  'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING',
];

export const commandKey = z.uuid();
const commandVersion = {
  caseId: nidhiReference,
  version: z.number().int().positive(),
  key: commandKey,
};
const disposition = z.enum(['return', 'reject']);
export const onboardingCommand = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('start'), key: commandKey,
    kind: z.enum(['ADMISSION', 'KYC_RENEWAL', 'CHANGE']),
    customerId: nidhiReference.optional(), memberId: nidhiReference.optional(),
  }).strict(),
  z.object({ command: z.literal('savePersonal'), ...commandVersion, value: onboardingPersonal }).strict(),
  z.object({ command: z.literal('saveContact'), ...commandVersion, value: onboardingContact }).strict(),
  z.object({ command: z.literal('saveMembership'), ...commandVersion, value: onboardingMembership }).strict(),
  z.object({ command: z.literal('screen'), ...commandVersion }).strict(),
  z.object({ command: z.literal('submit'), ...commandVersion }).strict(),
  z.object({ command: z.literal('reopen'), ...commandVersion }).strict(),
  z.object({ command: z.literal('cancel'), ...commandVersion }).strict(),
  z.object({ command: z.literal('prepareMembership'), ...commandVersion }).strict(),
  z.object({ command: z.literal('prepareNominees'), ...commandVersion }).strict(),
  z.object({
    command: z.literal('resolveDuplicate'), ...commandVersion,
    revisionId: nidhiReference, screeningId: nidhiReference, candidateId: nidhiReference,
    outcome: z.enum(['NOT_DUPLICATE', 'REJECT_DUPLICATE']), remarks: text(300).pipe(z.string().min(8)),
  }).strict(),
  z.object({
    command: z.literal('reviewKyc'), ...commandVersion, revisionId: nidhiReference,
    attestations: z.array(z.object({
      documentId: nidhiReference,
      evidenceId: nidhiReference,
      matchedPerson: z.literal(true),
      matchedReference: z.boolean(),
      checkedValidity: z.boolean(),
      matchedAddress: z.boolean(),
    }).strict()).max(4),
    remarks: text(300).pipe(z.string().min(8)),
    outcome: z.enum(['verify', 'return', 'reject']),
    affected: z.array(z.enum(onboardingSteps)).max(6),
  }).strict(),
  z.object({
    command: z.literal('reviewMembership'), ...commandVersion, revisionId: nidhiReference,
    workflowId: nidhiReference, workflowRevision: z.number().int().positive(),
    remarks: text(300).pipe(z.string().min(8)), outcome: z.union([z.literal('admit'), disposition]),
  }).strict(),
  z.object({ command: z.literal('createAdmissionShareRequest'), ...commandVersion }).strict(),
  z.object({
    command: z.literal('activateMembership'), ...commandVersion,
    remarks: text(300).pipe(z.string().min(8)),
  }).strict(),
  z.object({
    command: z.literal('reviewOnboardingNominees'), ...commandVersion,
    outcome: z.enum(['verify', 'return', 'reject']),
    remarks: text(500).pipe(z.string().min(8)),
  }).strict(),
]);

export const onboardingUpload = z.object({
  ...commandVersion,
  requirement: z.union([requirementKey, z.literal('nominee')]),
  type: z.union([documentType, z.literal('NOMINEE_PROOF')]),
  reference: text(40),
  expiresOn: date,
}).strict();

export type OnboardingCommand = z.infer<typeof onboardingCommand>;
export type OnboardingUpload = z.infer<typeof onboardingUpload>;
