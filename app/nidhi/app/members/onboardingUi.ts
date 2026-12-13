import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';

export type Labels = typeof en.nidhi;
export const onboardingApi = NIDHI_CUSTOMER_MEMBERS_API_PATH + '?onboarding=1';

export function membersHref(scope: string, values: Record<string, string> = {}) {
  const query = new URLSearchParams(scope);
  for (const [key, value] of Object.entries(values)) if (value) query.set(key, value);
  return NIDHI_CUSTOMER_MEMBERS_PATH + '?' + query.toString();
}

export function stageLabel(copy: Labels, stage: string) {
  const m = copy.memberOnboarding;
  const labels: Record<string, string> = {
    DRAFT: m.draft, RETURNED: copy.wp28StageReturned, DUPLICATE_REVIEW_REQUIRED: m.blocking,
    KYC_REVIEW_REQUIRED: m.kycReview, KYC_COMPLETE: m.kycComplete, MEMBERSHIP_REVIEW_REQUIRED: m.memberReview,
    SHARE_SUBSCRIPTION_PENDING: m.stageShareSubscriptionPending,
    SHARE_PAYMENT_PENDING: m.stageSharePaymentPending,
    SHARE_ALLOTMENT_PENDING: m.stageShareAllotmentPending,
    ACTIVATION_PENDING: m.stageActivationPending,
    ADMITTED: m.admitted, approved: m.admitted, REJECTED: copy.wp28StageRejected, rejected: copy.wp28StageRejected,
    CANCELLED: copy.wp28StageCancelled, exited: copy.customerExitedStatus, verification_pending: m.memberReview,
  };
  return labels[stage] ?? m.status;
}

export function documentLabel(copy: Labels, type: string) {
  const m = copy.memberOnboarding;
  const labels: Record<string, string> = {
    PAN: 'PAN', PASSPORT: m.passport, AADHAAR_LAST4: m.aadhaar, DRIVING_LICENSE: m.licence,
    VOTER_ID: m.voter, ADDRESS_PROOF: m.addressProof, identity: m.identity, address: m.addressProof,
    tax: m.tax, supporting: m.supporting, nominee: copy.customerNomineesTitle, NOMINEE_PROOF: copy.customerNomineeProofLabel,
  };
  return labels[type] ?? m.documents;
}

export function duplicateLabel(copy: Labels, status: string) {
  const m = copy.memberOnboarding;
  const labels: Record<string, string> = { stale: m.stale, unscreened: m.unscreened, blocking: m.blocking, clear: m.clear, cleared: m.cleared };
  return labels[status] ?? m.unscreened;
}

export function paymentConditionLabel(copy: Labels, condition?: string | null) {
  const m = copy.memberOnboarding;
  switch (condition) {
    case 'FULLY_PAID_BANK_SETTLED': return m.payCondBankSettled;
    case 'FULLY_PAID_BEFORE_SERVICE': return m.payCondBeforeService;
    case 'NONE_AT_ADMISSION':
    default: return m.payCondNoneAtAdmission;
  }
}

export function onboardingError(copy: Labels, code?: string) {
  const m = copy.memberOnboarding;
  if (code?.startsWith('NIDHI_STATUTORY_BOUND_EXCEEDED')) return m.statutoryViolationError;
  switch (code) {
    case 'NIDHI_ONBOARDING_STALE':
    case 'NIDHI_WORKFLOW_REVISION_CONFLICT': return m.stale;
    case 'NIDHI_KYC_EVIDENCE_REQUIRED': return m.missing;
    case 'NIDHI_POLICY_AUTHORITY_DENIED': return m.authorityDeniedError;
    case 'NIDHI_SELF_APPROVAL_PROHIBITED': return m.selfApprovalError;
    case 'NIDHI_ONBOARDING_OWNER_REQUIRED': return m.waiting;
    case 'NIDHI_ONBOARDING_POLICY_REQUIRED':
    case 'NIDHI_WORKFLOW_COMPLIANCE_BLOCKED':
    case 'NIDHI_CUSTOMER_EVIDENCE_STALE':
    case 'NIDHI_ACTIVE_POLICY_REQUIRED': return m.policyBlock;
    case 'NIDHI_ONBOARDING_DUPLICATE_REQUIRED': return m.blocking;
    case 'NIDHI_ADMISSION_SHARES_REQUIRED': return m.admissionSharesRequiredError;
    case 'NIDHI_ONBOARDING_INVALID':
    case 'NIDHI_ONBOARDING_FIELDS_REQUIRED':
    case 'NIDHI_ONBOARDING_ATTESTATION_REQUIRED': return m.invalid;
    case 'NIDHI_MEMBER_AGE': return m.ageError;
    case 'NIDHI_ONBOARDING_BIRTH_DATE':
    case 'NIDHI_KYC_DOC_FORMAT_INVALID':
    case 'NIDHI_KYC_DOC_EXPIRY_REQUIRED':
    case 'NIDHI_KYC_DOC_EXPIRED': return m.invalid;
    default: return code?.includes('EVIDENCE') ? m.fileError : copy.readError;
  }
}

export function caseDocumentHref(branch: string, caseId: string, revisionId: string, documentId: string, download = false) {
  return onboardingApi + '&' + new URLSearchParams({ branch, caseId, revisionId, documentId, ...(download ? { download: '1' } : {}) }).toString();
}
