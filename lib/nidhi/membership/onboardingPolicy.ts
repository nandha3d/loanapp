import { createHash } from 'node:crypto';
import { Prisma, type NidhiEncryptedEvidence, type NidhiOnboardingDocument } from '@prisma/client';
import { decryptField } from '@/lib/pii';
import type { NidhiPolicyActor } from '../policyStore';
import { NIDHI_ONBOARDING_FLAG, NIDHI_ONBOARDING_POLICY_PREFIX, onboardingPolicyDefinition } from './onboardingContract';
import { validateKycDocumentFormat } from './kycRules';

type Tx = Prisma.TransactionClient;
type Scope = Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'>;

export async function onboardingEnabled(tx: Tx, tenantId: string) {
  const setting = await tx.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_FLAG } },
    select: { value: true },
  });
  return setting?.value === '1';
}

export async function loadOnboardingPolicy(tx: Tx, { tenantId, appType, branchId }: Scope) {
  const now = new Date();
  const policy = await tx.nidhiPolicyVersion.findFirst({
    where: { tenantId, appType, appliesFrom: { lte: now }, appliesUntil: { gt: now },
      approval: { is: { approvedAt: { lte: now } } } },
    orderBy: [{ appliesFrom: 'desc' }, { id: 'desc' }],
    select: { id: true, versionCode: true },
  });
  if (!policy) return null;
  const effDay = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const [setting, terms] = await Promise.all([
    tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_POLICY_PREFIX + policy.id } },
      select: { value: true },
    }),
    tx.nidhiShareTerms.findFirst({
      where: {
        tenantId,
        appType,
        branchId,
        policyVersionId: policy.id,
        approvedAt: { lte: now },
        checkerId: { not: null },
        AND: [
          { OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: effDay } }] },
          { OR: [{ effectiveTo: null }, { effectiveTo: { gte: effDay } }] },
        ],
      },
      orderBy: [{ revisionNumber: 'desc' }, { approvedAt: 'desc' }],
      select: {
        id: true, revisionNumber: true, makerId: true, checkerId: true, minimumAge: true,
        minimumAdmissionShares: true, minimumFdShares: true, minimumRdShares: true, minimumSavingsShares: true,
        nominalValue: true, sharePaymentCondition: true, effectiveFrom: true, isSyntheticTraining: true, approvedAt: true,
      },
    }),
  ]);
  if (!setting || !terms?.checkerId || terms.checkerId === terms.makerId) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(setting.value);
  } catch {
    return null;
  }
  const definition = onboardingPolicyDefinition.safeParse(raw);
  if (!definition.success) return null;
  return {
    id: policy.id, code: policy.versionCode, digest: createHash('sha256').update(JSON.stringify(definition.data)).digest('hex'), ...definition.data,
    termsId: terms.id, termsRevision: terms.revisionNumber, minimumAge: terms.minimumAge,
    minimumAdmissionShares: terms.minimumAdmissionShares,
    minimumFdShares: terms.minimumFdShares, minimumRdShares: terms.minimumRdShares,
    minimumSavingsShares: terms.minimumSavingsShares,
    nominalValue: terms.nominalValue.toFixed(2),
    sharePaymentCondition: terms.sharePaymentCondition,
    effectiveFrom: terms.effectiveFrom?.toISOString().slice(0, 10) ?? null,
    isSyntheticTraining: terms.isSyntheticTraining,
    shareTermsApprovedAt: terms.approvedAt?.toISOString().slice(0, 10) ?? null,
  };
}

export type OnboardingPolicy = NonNullable<Awaited<ReturnType<typeof loadOnboardingPolicy>>>;

export type OnboardingAgeEligibilityStatus = 'ELIGIBLE' | 'UNDERAGE' | 'DOB_REQUIRED' | 'POLICY_REQUIRED';

export type MembershipEligibilitySummary = {
  applicantAge: number | null;
  minimumAge: number | null;
  ageStatus: OnboardingAgeEligibilityStatus;
  ageEligible: boolean;
  membershipSharesRequired: number;
  existingQualifyingShares: number;
  additionalRequiredShares: number;
  admissionSubscriptionAmount: string | null;
  nominalValue: string | null;
  minimumFdShares: number | null;
  minimumFdValue: string | null;
  minimumRdShares: number | null;
  minimumRdValue: string | null;
  minimumSavingsShares: number | null;
  minimumSavingsValue: string | null;
  sharePaymentCondition: string | null;
  shareTermsRevision: number | null;
  isSyntheticTraining: boolean;
  nomineeAdultAge: number | null;
  memberNumberPrefix: string | null;
  policyVersionCode: string | null;
  policyDigest: string | null;
  termsId: string | null;
  legalRegime: string | null;
  shareTermsApprovedAt: string | null;
};

export function calculateApplicantAgeOn(birthDate: string, asOfDate: string): number {
  return Number(asOfDate.slice(0, 4)) - Number(birthDate.slice(0, 4)) - Number(asOfDate.slice(5) < birthDate.slice(5));
}

export function buildMembershipEligibilitySummary(input: {
  birthDate?: string | null;
  asOfDate: string;
  policy: OnboardingPolicy | null;
  existingQualifyingShares?: number;
  policyVersionCode?: string | null;
  policyDigest?: string | null;
  legalRegime?: string | null;
  shareTermsApprovedAt?: string | null;
}): MembershipEligibilitySummary {
  const { birthDate, asOfDate, policy } = input;
  const hasValidBirthDate = !!birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && birthDate <= asOfDate;
  const applicantAge = hasValidBirthDate ? calculateApplicantAgeOn(birthDate, asOfDate) : null;
  const minimumAge = policy?.minimumAge ?? null;
  const ageStatus: OnboardingAgeEligibilityStatus = !policy
    ? 'POLICY_REQUIRED'
    : applicantAge == null
      ? 'DOB_REQUIRED'
      : applicantAge < policy.minimumAge
        ? 'UNDERAGE'
        : 'ELIGIBLE';

  const nominalDecimal = policy ? new Prisma.Decimal(policy.nominalValue) : null;
  const requiredAdm = policy?.minimumAdmissionShares ?? 0;
  const existing = Math.max(0, input.existingQualifyingShares ?? 0);
  const additional = Math.max(0, requiredAdm - existing);
  return {
    applicantAge,
    minimumAge,
    ageStatus,
    ageEligible: ageStatus === 'ELIGIBLE',
    membershipSharesRequired: requiredAdm,
    existingQualifyingShares: existing,
    additionalRequiredShares: additional,
    admissionSubscriptionAmount: nominalDecimal ? nominalDecimal.mul(additional).toFixed(2) : null,
    nominalValue: policy?.nominalValue ?? null,
    minimumFdShares: policy?.minimumFdShares ?? null,
    minimumFdValue: policy && nominalDecimal ? nominalDecimal.mul(policy.minimumFdShares).toFixed(2) : null,
    minimumRdShares: policy?.minimumRdShares ?? null,
    minimumRdValue: policy && nominalDecimal ? nominalDecimal.mul(policy.minimumRdShares).toFixed(2) : null,
    minimumSavingsShares: policy?.minimumSavingsShares ?? null,
    minimumSavingsValue: policy && nominalDecimal ? nominalDecimal.mul(policy.minimumSavingsShares).toFixed(2) : null,
    sharePaymentCondition: policy?.sharePaymentCondition ?? null,
    shareTermsRevision: policy?.termsRevision ?? null,
    isSyntheticTraining: policy?.isSyntheticTraining ?? false,
    nomineeAdultAge: policy?.nomineeAdultAge ?? null,
    memberNumberPrefix: policy?.memberNumberPrefix ?? null,
    policyVersionCode: input.policyVersionCode ?? policy?.code ?? null,
    policyDigest: input.policyDigest ?? policy?.digest ?? null,
    termsId: policy?.termsId ?? null,
    legalRegime: input.legalRegime ?? null,
    shareTermsApprovedAt: input.shareTermsApprovedAt ?? policy?.shareTermsApprovedAt ?? null,
  };
}

export type MemberServiceBlocker =
  | 'ELIGIBLE'
  | 'MEMBERSHIP_REQUIRED'
  | 'KYC_REQUIRED'
  | 'POLICY_REQUIRED'
  | 'INSUFFICIENT_SHARES'
  | 'NOMINEE_REQUIRED'
  | 'PRODUCT_REQUIRED'
  | 'LENDING_TERMS_REQUIRED'
  | 'COLLATERAL_REQUIRED'
  | 'UNSUPPORTED'
  | 'UNAUTHORIZED';

export type MemberServiceKey =
  | 'shares'
  | 'fd'
  | 'rd'
  | 'savings'
  | 'lending'
  | 'statements'
  | 'collections';

export type DepositProductLifecycleStatus =
  | 'ACTIVE'
  | 'PENDING_REVIEW'
  | 'DRAFT'
  | 'APPROVED_FUTURE'
  | 'EXPIRED'
  | 'RETIRED'
  | 'MISSING';

export interface MemberServiceEvaluation {
  key: MemberServiceKey;
  eligible: boolean;
  initiationAllowed?: boolean;
  reason: MemberServiceBlocker;
  blockingRequirement: MemberServiceBlocker;
  observedValue: string;
  requiredValue: string;
  responsibleRole: 'MAKER' | 'CHECKER' | 'NONE';
  correctiveActionCode: string;
  productLifecycleStatus?: DepositProductLifecycleStatus;
}

export function evaluateMemberServiceEligibility(input: {
  membershipApproved: boolean;
  currentKyc: boolean;
  hasOnboardingPolicy: boolean;
  netShareCount: number;
  nominalValue: string | null;
  minimumFdShares: number | null;
  minimumRdShares: number | null;
  minimumSavingsShares?: number | null;
  verifiedNomineeCount: number;
  unverifiedNomineeCount?: number;
  pendingNomineeRevision?: string | null;
  nominationDeferralReason?: string | null;
  hasApprovedFdProduct: boolean;
  hasApprovedRdProduct: boolean;
  fdProductStatus?: DepositProductLifecycleStatus;
  rdProductStatus?: DepositProductLifecycleStatus;
  savingsSupported?: boolean;
  collectionsAuthorized?: boolean;
  approvedLendingClasses: string[];
  hasEligibleFdCollateral: boolean;
  hasPledgedGoldCollateral: boolean;
  hasMortgagedPropertyCollateral: boolean;
  pendingShareApplications: number;
}) {
  const nominal = input.nominalValue ? new Prisma.Decimal(input.nominalValue) : null;
  const minimumFdValue = nominal && input.minimumFdShares != null ? nominal.mul(input.minimumFdShares).toFixed(2) : null;
  const minimumRdValue = nominal && input.minimumRdShares != null ? nominal.mul(input.minimumRdShares).toFixed(2) : null;
  const minSavShares = input.minimumSavingsShares ?? (input.hasOnboardingPolicy ? 1 : null);
  const minimumSavingsValue = nominal && minSavShares != null ? nominal.mul(minSavShares).toFixed(2) : null;
  const savingsSupported = input.savingsSupported ?? true;
  const collectionsAuthorized = input.collectionsAuthorized ?? true;
  const unverifiedNominees = input.unverifiedNomineeCount ?? 0;

  const baseReason = (): Exclude<MemberServiceBlocker, 'ELIGIBLE'> | null => {
    if (!input.membershipApproved) return 'MEMBERSHIP_REQUIRED';
    if (!input.currentKyc) return 'KYC_REQUIRED';
    if (!input.hasOnboardingPolicy) return 'POLICY_REQUIRED';
    return null;
  };

  const productLifecycleFor = (key: MemberServiceKey): DepositProductLifecycleStatus | undefined =>
    key === 'fd' ? input.fdProductStatus : key === 'rd' ? input.rdProductStatus : undefined;

  const roleForBlocker = (blocker: MemberServiceBlocker, key?: MemberServiceKey): 'MAKER' | 'CHECKER' | 'NONE' => {
    switch (blocker) {
      case 'ELIGIBLE':
        return 'NONE';
      case 'KYC_REQUIRED':
      case 'INSUFFICIENT_SHARES':
        return 'MAKER';
      case 'NOMINEE_REQUIRED':
        return unverifiedNominees > 0 ? 'CHECKER' : 'MAKER';
      case 'PRODUCT_REQUIRED': {
        const status = key ? productLifecycleFor(key) : undefined;
        return status === 'PENDING_REVIEW' || status === 'APPROVED_FUTURE' ? 'CHECKER' : 'MAKER';
      }
      case 'MEMBERSHIP_REQUIRED':
      case 'POLICY_REQUIRED':
      case 'LENDING_TERMS_REQUIRED':
        return 'CHECKER';
      case 'COLLATERAL_REQUIRED':
        return 'MAKER';
      default:
        return 'NONE';
    }
  };

  const actionForBlocker = (key: MemberServiceKey, blocker: MemberServiceBlocker): string => {
    if (blocker === 'ELIGIBLE') return 'NONE';
    if (blocker === 'NOMINEE_REQUIRED') {
      return unverifiedNominees > 0 ? 'VERIFY_NOMINEE' : 'SUBMIT_NOMINEE';
    }
    if (blocker === 'INSUFFICIENT_SHARES') return 'PURCHASE_SHARES';
    if (blocker === 'KYC_REQUIRED') return 'RENEW_KYC';
    if (blocker === 'MEMBERSHIP_REQUIRED') return 'COMPLETE_ONBOARDING';
    if (blocker === 'COLLATERAL_REQUIRED') return 'REGISTER_COLLATERAL';
    if (blocker === 'PRODUCT_REQUIRED') return 'CONFIGURE_DEPOSIT_PRODUCT';
    if (blocker === 'LENDING_TERMS_REQUIRED') return 'CONFIGURE_LENDING_TERMS';
    if (blocker === 'POLICY_REQUIRED') return 'CONFIGURE_POLICY';
    return `UNBLOCK_${key.toUpperCase()}`;
  };

  const sharesBlocker = baseReason();
  const shares = sharesBlocker === null;

  const evaluateDeposit = (
    minShares: number | null,
    hasProduct: boolean,
    requireNominee = true,
    supported = true,
  ): { eligible: boolean; reason: MemberServiceBlocker } => {
    if (!supported) return { eligible: false, reason: 'UNSUPPORTED' };
    const base = baseReason();
    if (base) return { eligible: false, reason: base };
    if (minShares == null) return { eligible: false, reason: 'POLICY_REQUIRED' };
    if (input.netShareCount < minShares) return { eligible: false, reason: 'INSUFFICIENT_SHARES' };
    if (requireNominee && input.verifiedNomineeCount < 1) return { eligible: false, reason: 'NOMINEE_REQUIRED' };
    if (!hasProduct) return { eligible: false, reason: 'PRODUCT_REQUIRED' };
    return { eligible: true, reason: 'ELIGIBLE' };
  };

  const fdCheck = evaluateDeposit(input.minimumFdShares, input.hasApprovedFdProduct, true, true);
  const rdCheck = evaluateDeposit(input.minimumRdShares, input.hasApprovedRdProduct, true, true);
  const savingsCheck = evaluateDeposit(minSavShares, true, false, savingsSupported);

  const classes = new Set(input.approvedLendingClasses);
  const hasCollateral =
    (classes.has('FD_LIEN') && input.hasEligibleFdCollateral) ||
    (classes.has('GOLD') && input.hasPledgedGoldCollateral) ||
    (classes.has('PROPERTY') && input.hasMortgagedPropertyCollateral);

  let lendingReason: MemberServiceBlocker = 'ELIGIBLE';
  if (!input.membershipApproved) lendingReason = 'MEMBERSHIP_REQUIRED';
  else if (!input.currentKyc) lendingReason = 'KYC_REQUIRED';
  else if (classes.size === 0) lendingReason = 'LENDING_TERMS_REQUIRED';
  else if (!hasCollateral) lendingReason = 'COLLATERAL_REQUIRED';

  const lendingCanInitiate = input.membershipApproved && input.currentKyc && classes.size > 0;
  const statementsReason: MemberServiceBlocker = !input.membershipApproved
    ? 'MEMBERSHIP_REQUIRED'
    : 'ELIGIBLE';
  const collectionsReason: MemberServiceBlocker = !input.membershipApproved
    ? 'MEMBERSHIP_REQUIRED'
    : !input.currentKyc
      ? 'KYC_REQUIRED'
      : !collectionsAuthorized
        ? 'UNAUTHORIZED'
        : 'ELIGIBLE';

  const nomineeObserved =
    input.verifiedNomineeCount > 0
      ? `${input.verifiedNomineeCount} verified`
      : unverifiedNominees > 0
        ? `${unverifiedNominees} pending verification`
        : input.nominationDeferralReason
          ? `Deferred`
          : '0 verified';

  const observedFor = (key: MemberServiceKey, blocker: MemberServiceBlocker, minReqShares?: number | null): string => {
    if (blocker === 'MEMBERSHIP_REQUIRED') return 'Pending membership';
    if (blocker === 'KYC_REQUIRED') return 'KYC incomplete/expired';
    if (blocker === 'POLICY_REQUIRED') return 'No approved policy';
    if (blocker === 'INSUFFICIENT_SHARES') return `${input.netShareCount} shares`;
    if (blocker === 'NOMINEE_REQUIRED') return nomineeObserved;
    if (blocker === 'PRODUCT_REQUIRED') {
      const status = productLifecycleFor(key);
      if (status === 'PENDING_REVIEW') return 'Pending Checker review';
      if (status === 'DRAFT') return 'Draft saved (not submitted)';
      if (status === 'APPROVED_FUTURE') return 'Approved (future effective date)';
      if (status === 'EXPIRED') return 'Scheme expired';
      if (status === 'RETIRED') return 'Scheme retired';
      return 'No active approved product';
    }
    if (blocker === 'LENDING_TERMS_REQUIRED') return 'No approved lending terms';
    if (blocker === 'COLLATERAL_REQUIRED') return 'No pledged/mortgaged collateral';
    if (blocker === 'UNAUTHORIZED') return 'Role not authorized';
    if (blocker === 'UNSUPPORTED') return 'Disabled';
    if (minReqShares != null) return `${input.netShareCount} shares · ${input.verifiedNomineeCount} verified nominees`;
    if (key === 'lending') return `Eligible collateral (${input.approvedLendingClasses.join(', ')})`;
    return 'Active';
  };

  const requiredFor = (key: MemberServiceKey, blocker: MemberServiceBlocker, minReqShares?: number | null): string => {
    if (blocker === 'MEMBERSHIP_REQUIRED') return 'Approved member';
    if (blocker === 'KYC_REQUIRED') return 'Verified current KYC';
    if (blocker === 'POLICY_REQUIRED') return 'Approved onboarding policy';
    if (blocker === 'INSUFFICIENT_SHARES') return `${minReqShares ?? 0} shares`;
    if (blocker === 'NOMINEE_REQUIRED') return '>= 1 verified nominee';
    if (blocker === 'PRODUCT_REQUIRED') return 'Approved deposit product';
    if (blocker === 'LENDING_TERMS_REQUIRED') return 'Approved lending policy terms';
    if (blocker === 'COLLATERAL_REQUIRED') return 'Eligible FD, Gold, or Property collateral';
    if (blocker === 'UNAUTHORIZED') return 'Authorized collection role';
    if (blocker === 'UNSUPPORTED') return 'Enabled deposit capability';
    if (minReqShares != null) return `>= ${minReqShares} shares`;
    if (key === 'lending') return 'Membership, KYC, terms & collateral';
    return 'Active membership';
  };

  const services: MemberServiceEvaluation[] = [
    {
      key: 'shares',
      eligible: shares,
      reason: sharesBlocker ?? 'ELIGIBLE',
      blockingRequirement: sharesBlocker ?? 'ELIGIBLE',
      observedValue: observedFor('shares', sharesBlocker ?? 'ELIGIBLE', 0),
      requiredValue: requiredFor('shares', sharesBlocker ?? 'ELIGIBLE', 0),
      responsibleRole: roleForBlocker(sharesBlocker ?? 'ELIGIBLE'),
      correctiveActionCode: actionForBlocker('shares', sharesBlocker ?? 'ELIGIBLE'),
    },
    {
      key: 'fd',
      eligible: fdCheck.eligible,
      reason: fdCheck.reason,
      blockingRequirement: fdCheck.reason,
      observedValue: observedFor('fd', fdCheck.reason, input.minimumFdShares),
      requiredValue: requiredFor('fd', fdCheck.reason, input.minimumFdShares),
      responsibleRole: roleForBlocker(fdCheck.reason, 'fd'),
      correctiveActionCode: actionForBlocker('fd', fdCheck.reason),
      ...(input.fdProductStatus ? { productLifecycleStatus: input.fdProductStatus } : {}),
    },
    {
      key: 'rd',
      eligible: rdCheck.eligible,
      reason: rdCheck.reason,
      blockingRequirement: rdCheck.reason,
      observedValue: observedFor('rd', rdCheck.reason, input.minimumRdShares),
      requiredValue: requiredFor('rd', rdCheck.reason, input.minimumRdShares),
      responsibleRole: roleForBlocker(rdCheck.reason, 'rd'),
      correctiveActionCode: actionForBlocker('rd', rdCheck.reason),
      ...(input.rdProductStatus ? { productLifecycleStatus: input.rdProductStatus } : {}),
    },
    {
      key: 'savings',
      eligible: savingsCheck.eligible,
      reason: savingsCheck.reason,
      blockingRequirement: savingsCheck.reason,
      observedValue: observedFor('savings', savingsCheck.reason, minSavShares),
      requiredValue: requiredFor('savings', savingsCheck.reason, minSavShares),
      responsibleRole: roleForBlocker(savingsCheck.reason),
      correctiveActionCode: actionForBlocker('savings', savingsCheck.reason),
    },
    {
      key: 'lending',
      eligible: lendingReason === 'ELIGIBLE',
      initiationAllowed: lendingCanInitiate,
      reason: lendingReason,
      blockingRequirement: lendingReason,
      observedValue: observedFor('lending', lendingReason),
      requiredValue: requiredFor('lending', lendingReason),
      responsibleRole: roleForBlocker(lendingReason),
      correctiveActionCode: actionForBlocker('lending', lendingReason),
    },
    {
      key: 'statements',
      eligible: statementsReason === 'ELIGIBLE',
      reason: statementsReason,
      blockingRequirement: statementsReason,
      observedValue: observedFor('statements', statementsReason),
      requiredValue: requiredFor('statements', statementsReason),
      responsibleRole: roleForBlocker(statementsReason),
      correctiveActionCode: actionForBlocker('statements', statementsReason),
    },
    {
      key: 'collections',
      eligible: collectionsReason === 'ELIGIBLE',
      reason: collectionsReason,
      blockingRequirement: collectionsReason,
      observedValue: observedFor('collections', collectionsReason),
      requiredValue: requiredFor('collections', collectionsReason),
      responsibleRole: roleForBlocker(collectionsReason),
      correctiveActionCode: actionForBlocker('collections', collectionsReason),
    },
  ];

  const overallEligible = services.every((s) => s.eligible);

  return {
    shares,
    fd: fdCheck.eligible,
    rd: rdCheck.eligible,
    savings: savingsCheck.eligible,
    lending: lendingReason === 'ELIGIBLE',
    overallEligible,
    lendingEntry: {
      canInitiate: lendingCanInitiate,
      reason: lendingReason,
    },
    services,
    minimumFd: input.minimumFdShares ?? undefined,
    minimumRd: input.minimumRdShares ?? undefined,
    minimumSavings: minSavShares ?? undefined,
    nominalValue: input.nominalValue,
    minimumFdValue,
    minimumRdValue,
    minimumSavingsValue,
    netShareCount: input.netShareCount,
    verifiedNomineeCount: input.verifiedNomineeCount,
    unverifiedNomineeCount: unverifiedNominees,
    pendingShareApplications: input.pendingShareApplications,
    reasons: {
      shares: sharesBlocker ?? ('ELIGIBLE' as const),
      fd: fdCheck.reason,
      rd: rdCheck.reason,
      savings: savingsCheck.reason,
      lending: lendingReason,
    },
  };
}

export type MemberLifecycleStepKey =
  | 'registration'
  | 'kyc'
  | 'membershipReview'
  | 'shareSubscription'
  | 'sharePayment'
  | 'shareAllotment'
  | 'activation'
  | 'services';

export type MemberLifecycleStepStatus = 'DONE' | 'CURRENT' | 'PENDING' | 'SKIPPED' | 'RETURNED' | 'BLOCKED';
export type MemberLifecycleRole = 'MAKER' | 'CHECKER' | 'COMPLETED';

export type MemberLifecycleSnapshot = {
  currentStage: string;
  responsibleRole: MemberLifecycleRole;
  pendingActionCode: string;
  nextStageCode: string;
  hasActiveServices: boolean;
  shareBreakdown?: {
    admissionSharesRequired: number;
    additionalShareAppsCount: number;
    additionalAllottedShares: number;
    totalQualifyingShares: number;
  };
  steps: Array<{
    key: MemberLifecycleStepKey;
    status: MemberLifecycleStepStatus;
    responsibleRole: MemberLifecycleRole;
  }>;
};

export function resolveStageResponsibleRole(stage: string): MemberLifecycleRole {
  switch (stage) {
    case 'DUPLICATE_REVIEW_REQUIRED':
    case 'KYC_REVIEW_REQUIRED':
    case 'KYC_COMPLETE':
    case 'MEMBERSHIP_REVIEW_REQUIRED':
    case 'ACTIVATION_PENDING':
      return 'CHECKER';
    case 'SHARE_PAYMENT_PENDING':
    case 'SHARE_ALLOTMENT_PENDING':
      return 'CHECKER';
    case 'ADMITTED':
    case 'approved':
    case 'REJECTED':
    case 'rejected':
    case 'CANCELLED':
      return 'COMPLETED';
    default:
      return 'MAKER';
  }
}

export function buildMemberLifecycle(input: {
  stage: string;
  minimumAdmissionShares: number;
  hasAdmissionShareApp: boolean;
  shareFunded: boolean;
  shareAllotted: boolean;
  membershipApproved: boolean;
  netShareCount: number;
  hasActiveServices?: boolean;
  additionalShareAppsCount?: number;
  additionalAllottedShares?: number;
}): MemberLifecycleSnapshot {
  const { stage, membershipApproved, minimumAdmissionShares } = input;
  const admitted = membershipApproved || stage === 'ADMITTED' || stage === 'approved';
  const additionalApps = input.additionalShareAppsCount ?? 0;
  const additionalAllottedShares = input.additionalAllottedShares ?? (additionalApps > 0 ? input.netShareCount : 0);
  const shareFlowRequired =
    minimumAdmissionShares > 0 ||
    input.hasAdmissionShareApp ||
    ['SHARE_SUBSCRIPTION_PENDING', 'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING'].includes(stage);
  const completedAdditionalPurchase = !shareFlowRequired && (additionalApps > 0 || input.netShareCount > 0);
  const kycDone = !['DRAFT', 'RETURNED', 'DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED', 'REJECTED', 'CANCELLED'].includes(stage);
  const reviewDone =
    admitted ||
    ['SHARE_SUBSCRIPTION_PENDING', 'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING'].includes(stage);

  let pendingActionCode = 'COMPLETE_DRAFT';
  let nextStageCode = 'KYC_VERIFICATION';
  let responsibleRole: MemberLifecycleRole = resolveStageResponsibleRole(stage);

  switch (stage) {
    case 'DRAFT':
      pendingActionCode = 'COMPLETE_DRAFT';
      nextStageCode = 'KYC_VERIFICATION';
      responsibleRole = 'MAKER';
      break;
    case 'RETURNED':
      pendingActionCode = 'CORRECT_RETURNED';
      nextStageCode = 'KYC_VERIFICATION';
      responsibleRole = 'MAKER';
      break;
    case 'DUPLICATE_REVIEW_REQUIRED':
      pendingActionCode = 'RESOLVE_DUPLICATES';
      nextStageCode = 'KYC_VERIFICATION';
      responsibleRole = 'CHECKER';
      break;
    case 'KYC_REVIEW_REQUIRED':
      pendingActionCode = 'VERIFY_KYC';
      nextStageCode = 'MEMBERSHIP_REVIEW';
      responsibleRole = 'CHECKER';
      break;
    case 'KYC_COMPLETE':
      pendingActionCode = 'PREPARE_MEMBERSHIP';
      nextStageCode = 'MEMBERSHIP_REVIEW';
      responsibleRole = 'CHECKER';
      break;
    case 'MEMBERSHIP_REVIEW_REQUIRED':
      pendingActionCode = 'REVIEW_MEMBERSHIP';
      nextStageCode = minimumAdmissionShares > 0 ? 'SHARE_SUBSCRIPTION' : 'FINANCIAL_SERVICES';
      responsibleRole = 'CHECKER';
      break;
    case 'SHARE_SUBSCRIPTION_PENDING':
      pendingActionCode = 'REQUEST_ADMISSION_SHARES';
      nextStageCode = 'SHARE_PAYMENT';
      responsibleRole = 'MAKER';
      break;
    case 'SHARE_PAYMENT_PENDING':
      pendingActionCode = 'SETTLE_SHARE_PAYMENT';
      nextStageCode = 'SHARE_ALLOTMENT';
      responsibleRole = 'CHECKER';
      break;
    case 'SHARE_ALLOTMENT_PENDING':
      pendingActionCode = 'ALLOT_ADMISSION_SHARES';
      nextStageCode = 'MEMBERSHIP_ACTIVATION';
      responsibleRole = 'CHECKER';
      break;
    case 'ACTIVATION_PENDING':
      pendingActionCode = 'ACTIVATE_MEMBERSHIP';
      nextStageCode = 'FINANCIAL_SERVICES';
      responsibleRole = 'CHECKER';
      break;
    case 'ADMITTED':
    case 'approved':
      pendingActionCode = 'USE_MEMBER_SERVICES';
      nextStageCode = 'NONE';
      responsibleRole = 'COMPLETED';
      break;
    default:
      pendingActionCode = 'CLOSED';
      nextStageCode = 'NONE';
      responsibleRole = 'COMPLETED';
      break;
  }

  const isTerminalRejected = ['REJECTED', 'rejected', 'CANCELLED'].includes(stage);
  const steps: MemberLifecycleSnapshot['steps'] = [
    {
      key: 'registration',
      status: stage === 'RETURNED' ? 'RETURNED' : stage === 'DRAFT' ? 'CURRENT' : isTerminalRejected ? 'DONE' : 'DONE',
      responsibleRole: 'MAKER',
    },
    {
      key: 'kyc',
      status: kycDone
        ? 'DONE'
        : ['DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED'].includes(stage)
          ? 'CURRENT'
          : isTerminalRejected
            ? 'BLOCKED'
            : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'membershipReview',
      status: reviewDone
        ? 'DONE'
        : ['KYC_COMPLETE', 'MEMBERSHIP_REVIEW_REQUIRED'].includes(stage)
          ? 'CURRENT'
          : isTerminalRejected
            ? 'BLOCKED'
            : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'shareSubscription',
      status: completedAdditionalPurchase
        ? 'DONE'
        : !shareFlowRequired
          ? 'SKIPPED'
          : input.hasAdmissionShareApp || ['SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING'].includes(stage) || admitted
            ? 'DONE'
            : stage === 'SHARE_SUBSCRIPTION_PENDING'
              ? 'CURRENT'
              : 'PENDING',
      responsibleRole: 'MAKER',
    },
    {
      key: 'sharePayment',
      status: completedAdditionalPurchase
        ? 'DONE'
        : !shareFlowRequired
          ? 'SKIPPED'
          : input.shareFunded || ['SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING'].includes(stage) || admitted
            ? 'DONE'
            : stage === 'SHARE_PAYMENT_PENDING'
              ? 'CURRENT'
              : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'shareAllotment',
      status: completedAdditionalPurchase
        ? (input.netShareCount > 0 || additionalAllottedShares > 0 ? 'DONE' : 'CURRENT')
        : !shareFlowRequired
          ? 'SKIPPED'
          : input.shareAllotted || stage === 'ACTIVATION_PENDING' || admitted
            ? 'DONE'
            : stage === 'SHARE_ALLOTMENT_PENDING'
              ? 'CURRENT'
              : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'activation',
      status: admitted ? 'DONE' : stage === 'ACTIVATION_PENDING' ? 'CURRENT' : isTerminalRejected ? 'BLOCKED' : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'services',
      status: admitted ? (input.hasActiveServices || input.netShareCount > 0 ? 'DONE' : 'CURRENT') : 'PENDING',
      responsibleRole: admitted ? 'COMPLETED' : 'MAKER',
    },
  ];

  return {
    currentStage: stage,
    responsibleRole,
    pendingActionCode,
    nextStageCode,
    hasActiveServices: Boolean(input.hasActiveServices),
    shareBreakdown: {
      admissionSharesRequired: minimumAdmissionShares,
      additionalShareAppsCount: additionalApps,
      additionalAllottedShares,
      totalQualifyingShares: input.netShareCount,
    },
    steps,
  };
}

export function validateOnboardingDocument(type: string, reference: string, expiresOn: string | null) {
  if (type === 'ADDRESS_PROOF') {
    if (reference || expiresOn) throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
    return '';
  }
  if (type !== 'PASSPORT' && expiresOn) throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
  if (type === 'AADHAAR_LAST4' && !/^\d{4}$/.test(reference)) throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
  return validateKycDocumentFormat({ documentType: type, documentNumber: reference, expiryDate: expiresOn }).normalizedNumber;
}

export function documentBytes(
  scope: Scope, caseId: string, document: NidhiOnboardingDocument, artifact: NidhiEncryptedEvidence,
) {
  if (artifact.tenantId !== scope.tenantId || artifact.appType !== scope.appType || artifact.branchId !== scope.branchId ||
      artifact.id !== document.evidenceId || artifact.category !== 'KYC' || artifact.subjectRef !== caseId ||
      artifact.revision !== document.evidenceVersion || artifact.checksumSha256 !== document.evidenceDigest ||
      !document.scanner || !document.scannedAt) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
  const content = Buffer.from(decryptField(artifact.encryptedContent) ?? '', 'base64');
  if (content.length !== artifact.sizeBytes || createHash('sha256').update(content).digest('hex') !== document.evidenceDigest) {
    throw new Error('NIDHI_EVIDENCE_INTEGRITY_FAILED');
  }
  return content;
}

export async function requireCurrentOnboardingKyc(
  tx: Tx, { tenantId, appType, branchId }: Scope, customerId: string, options?: { admissionCaseId?: string },
) {
  const scope = { tenantId, appType, branchId };
  if (!(await onboardingEnabled(tx, scope.tenantId))) {
    const existing = await tx.nidhiOnboardingCase.findFirst({ where: { ...scope, customerId }, select: { id: true } });
    if (!existing) return;
  }
  const customer = await tx.customer.findFirst({
    where: { ...scope, id: customerId, deletedAt: null },
    select: { kycVerifiedAt: true, kycVerifiedById: true, kycMethod: true, kycStatus: true },
  });
  if (customer?.kycStatus !== 'verified' || customer.kycMethod !== 'manual_onboarding_review' ||
      !customer.kycVerifiedAt || !customer.kycVerifiedById) throw new Error('NIDHI_MEMBER_KYC_REQUIRED');
  const review = await tx.nidhiOnboardingEvent.findFirst({
    where: {
      action: 'KYC_VERIFIED', actorId: customer.kycVerifiedById, createdAt: customer.kycVerifiedAt,
      application: { ...scope, customerId, ...(options?.admissionCaseId ? { id: options.admissionCaseId } : {}) },
    },
    include: { application: true, revision: { include: { documents: { include: { evidence: true } } } } },
  });
  const policy = await loadOnboardingPolicy(tx, scope);
  if (!review || !policy || review.revision.policyId !== policy.id || review.revision.policyDigest !== policy.digest ||
      review.revision.termsId !== policy.termsId || review.actorId === review.application.makerId ||
      review.application.revisionNo !== review.revision.number) throw new Error('NIDHI_MEMBER_KYC_REQUIRED');

  const pending = await tx.nidhiOnboardingCase.findFirst({
    where: { ...scope, customerId, id: { not: review.caseId }, kind: { in: ['CHANGE', 'KYC_RENEWAL'] }, stage: { notIn: ['ADMITTED', 'CANCELLED', 'REJECTED'] } },
    select: { id: true },
  });
  if (pending) throw new Error('NIDHI_MEMBER_KYC_REQUIRED');

  for (const slot of policy.documents) {
    const document = review.revision.documents.find((item) => item.requirement === slot.key);
    if (!document) {
      if (slot.required) throw new Error('NIDHI_KYC_EVIDENCE_REQUIRED');
      continue;
    }
    documentBytes(scope, review.caseId, document, document.evidence);
    validateOnboardingDocument(document.documentType, decryptField(document.reference) ?? '', document.expiresOn);
  }
}
