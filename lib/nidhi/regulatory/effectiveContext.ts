import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { NIDHI_APP_TYPE } from '../edition';
import { isInvalidRegulatoryUrl } from '../regulatorySourceCatalogue';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const OPEN_ENDED_SENTINEL = '9999-12-31';

export type PolicyReviewLifecycleStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVOKED';

export type PolicyEffectiveLifecycleStatus =
  | 'NOT_APPROVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'REVOKED';

export type PolicyOperationalEligibility =
  | 'ELIGIBLE_PROFESSIONAL'
  | 'ELIGIBLE_SANDBOX_SIMULATION'
  | 'NEEDS_PROFESSIONAL_REVIEW'
  | 'SOURCE_UNVERIFIED'
  | 'STALE'
  | 'RESTRICTED_SERVICING_ONLY'
  | 'BLOCKED';

export type PolicyLifecycleClassification = {
  reviewStatus: PolicyReviewLifecycleStatus;
  effectiveStatus: PolicyEffectiveLifecycleStatus;
  operationalEligibility: PolicyOperationalEligibility;
  isSyntheticTraining: boolean;
  reasonCodes: string[];
};

export function formatIndiaBusinessDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isValidBusinessDate(raw: string | null | undefined): raw is string {
  if (!raw || !ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseBusinessDateUtc(raw: string): Date {
  if (!isValidBusinessDate(raw)) {
    throw new Error('NIDHI_INVALID_BUSINESS_DATE');
  }
  return new Date(`${raw}T00:00:00.000Z`);
}

/** Half-open interval [fromIso, toIso): true iff fromIso <= dateIso < toIso (or open-ended when toIso is null). */
export function isDateInHalfOpenWindow(
  dateIso: string,
  fromIso: string,
  toIso: string | null,
): boolean {
  if (!isValidBusinessDate(dateIso) || !isValidBusinessDate(fromIso)) return false;
  if (toIso !== null && !isValidBusinessDate(toIso)) return false;
  if (toIso !== null && toIso <= fromIso) return false;
  return dateIso >= fromIso && (toIso === null || dateIso < toIso);
}

/** True iff two half-open intervals [aFrom, aTo) and [bFrom, bTo) share at least one calendar day. */
export function windowsOverlapHalfOpen(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null,
): boolean {
  const endA = aTo ?? OPEN_ENDED_SENTINEL;
  const endB = bTo ?? OPEN_ENDED_SENTINEL;
  return aFrom < endB && bFrom < endA;
}

export function computeCanonicalPolicyDigestFromFields(input: {
  versionCode: string;
  legalEntityRef: string;
  legalRegime: string;
  appliesFrom: string;
  appliesUntil: string;
  sourceRegister: unknown;
}): string {
  const sortedSources = Array.isArray(input.sourceRegister)
    ? [...input.sourceRegister]
        .map((entry) => {
          const item = (entry ?? {}) as Record<string, unknown>;
          return {
            ruleId: String(item.ruleId ?? ''),
            sourceId: item.sourceId ? String(item.sourceId) : null,
            url: String(item.url ?? ''),
            section: String(item.section ?? ''),
            statuteRef: item.statuteRef ? String(item.statuteRef) : null,
            reviewStatus: item.reviewStatus ? String(item.reviewStatus) : null,
          };
        })
        .sort((a, b) => a.ruleId.localeCompare(b.ruleId))
    : [];

  return createHash('sha256')
    .update(
      JSON.stringify({
        versionCode: input.versionCode,
        legalEntityRef: input.legalEntityRef,
        legalRegime: input.legalRegime,
        appliesFrom: input.appliesFrom,
        appliesUntil: input.appliesUntil,
        sourceRegister: sortedSources,
      }),
    )
    .digest('hex');
}

export function detectSyntheticTrainingPolicy(input: {
  versionCode: string;
  legalEntityRef: string;
  sourceRegister: unknown;
}): boolean {
  if (/^(?:NIDHI-)?(?:SANDBOX|DEMO|SYNTH|TEST)/i.test(input.versionCode)) return true;
  if (/synthetic|sandbox|demo/i.test(input.legalEntityRef)) return true;
  if (Array.isArray(input.sourceRegister)) {
    return input.sourceRegister.some((entry) => {
      const s = (entry ?? {}) as { reviewStatus?: string; url?: string };
      return (
        s.reviewStatus === 'SYNTHETIC_TRAINING_FIXTURE' ||
        (typeof s.url === 'string' && isInvalidRegulatoryUrl(s.url))
      );
    });
  }
  return false;
}

export function classifyPolicyVersionLifecycle(input: {
  versionCode: string;
  legalEntityRef: string;
  appliesFromIso: string;
  appliesUntilIso: string;
  asOfDateIso: string;
  isApproved: boolean;
  isRejected: boolean;
  isRevoked: boolean;
  sourceRegister: unknown;
  hasPublishedProfessionalBundle?: boolean;
  hasPendingSourceReassessment?: boolean;
  operatingStatus?: string | null;
}): PolicyLifecycleClassification {
  const reasonCodes: string[] = [];
  const isSyntheticTraining = detectSyntheticTrainingPolicy({
    versionCode: input.versionCode,
    legalEntityRef: input.legalEntityRef,
    sourceRegister: input.sourceRegister,
  });
  const hasInvalidSourceUrl =
    Array.isArray(input.sourceRegister) &&
    input.sourceRegister.some((entry) => {
      const u = (entry as { url?: unknown })?.url;
      return typeof u === 'string' && isInvalidRegulatoryUrl(u);
    });
  const hasPendingSource =
    Array.isArray(input.sourceRegister) &&
    input.sourceRegister.some((entry) => {
      const s = (entry as { reviewStatus?: unknown })?.reviewStatus;
      return s === 'OFFICIAL_ARCHIVE_PENDING' || s === 'SYNTHETIC_TRAINING_FIXTURE' || !s;
    });

  let reviewStatus: PolicyReviewLifecycleStatus = 'PENDING_REVIEW';
  if (input.isRevoked) {
    reviewStatus = 'REVOKED';
    reasonCodes.push('POLICY_REVOKED');
  } else if (input.isRejected) {
    reviewStatus = 'REJECTED';
    reasonCodes.push('POLICY_REJECTED');
  } else if (input.isApproved) {
    reviewStatus = 'APPROVED';
  } else {
    reasonCodes.push('POLICY_APPROVAL_PENDING');
  }

  let effectiveStatus: PolicyEffectiveLifecycleStatus = 'NOT_APPROVED';
  if (input.isRevoked) {
    effectiveStatus = 'REVOKED';
  } else if (input.isApproved && !input.isRejected) {
    if (input.asOfDateIso < input.appliesFromIso) {
      effectiveStatus = 'SCHEDULED';
      reasonCodes.push('POLICY_EFFECTIVE_FUTURE');
    } else if (input.asOfDateIso >= input.appliesUntilIso) {
      effectiveStatus = 'EXPIRED';
      reasonCodes.push('POLICY_EFFECTIVE_EXPIRED');
    } else {
      effectiveStatus = 'ACTIVE';
    }
  }

  if (isSyntheticTraining) reasonCodes.push('SYNTHETIC_TRAINING_PROVENANCE');
  if (hasInvalidSourceUrl) reasonCodes.push('SOURCE_URL_INVALID_OR_LEGACY');
  if (hasPendingSource) reasonCodes.push('SOURCE_ARCHIVE_PENDING');
  if (input.hasPendingSourceReassessment) reasonCodes.push('SOURCE_REASSESSMENT_REQUIRED');

  let operationalEligibility: PolicyOperationalEligibility;
  if (input.isRevoked || input.isRejected || effectiveStatus === 'EXPIRED' || effectiveStatus === 'NOT_APPROVED') {
    operationalEligibility = 'BLOCKED';
  } else if (effectiveStatus === 'SCHEDULED') {
    operationalEligibility = 'STALE';
  } else if (input.operatingStatus === 'SUSPENDED' || input.operatingStatus === 'RESTRICTED_SERVICING_ONLY') {
    operationalEligibility = 'RESTRICTED_SERVICING_ONLY';
    reasonCodes.push('COMPANY_OPERATING_RESTRICTED');
  } else if (input.hasPendingSourceReassessment) {
    operationalEligibility = 'STALE';
  } else if (hasInvalidSourceUrl) {
    operationalEligibility = 'SOURCE_UNVERIFIED';
  } else if (isSyntheticTraining || !input.hasPublishedProfessionalBundle) {
    operationalEligibility = 'ELIGIBLE_SANDBOX_SIMULATION';
    if (!input.hasPublishedProfessionalBundle) {
      reasonCodes.push('PROFESSIONAL_BUNDLE_REQUIRED');
    }
  } else {
    operationalEligibility = 'ELIGIBLE_PROFESSIONAL';
  }

  return {
    reviewStatus,
    effectiveStatus,
    operationalEligibility,
    isSyntheticTraining,
    reasonCodes,
  };
}

export type EffectivePolicyContext = {
  valueDate: string;
  knowledgeAt: string;
  mode: 'SANDBOX' | 'PROFESSIONAL';
  policy: {
    id: string;
    versionCode: string;
    legalEntityRef: string;
    legalRegime: string;
    appliesFrom: string;
    appliesUntil: string;
    approvedAt: string | null;
    canonicalDigest: string;
    evidenceHash: string;
    isSyntheticTraining: boolean;
  } | null;
  policyDigest: string | null;
  bundle: {
    id: string;
    bundleCode: string;
    reviewStatus: string;
    bundleDigest: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    clauseRevisionIdsJson: unknown;
  } | null;
  bundleDigest: string | null;
  applicabilityProfile: {
    id: string;
    cohort: string | null;
    revision: number;
    operatingStatus: string | null;
    approvedAt: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
  } | null;
  reviewStatus: PolicyReviewLifecycleStatus;
  effectiveStatus: PolicyEffectiveLifecycleStatus;
  operationalEligibility: PolicyOperationalEligibility;
  ambiguousPolicyConflict: boolean;
  hasPendingSourceReassessment: boolean;
  reasonCodes: string[];
};

type DbLike = Prisma.TransactionClient | PrismaClient;

/**
 * Single authoritative effective-policy context resolver (P1-R02).
 * Uses half-open [from, to) calendar windows and knowledge timestamp filtering so
 * preview, submit, review, execution, and Phase 1-5 readiness agree on the exact same basis.
 */
export async function resolveEffectivePolicyContextInTx(
  db: DbLike,
  scope: { tenantId: string; appType?: string },
  options: {
    valueDate: string;
    knowledgeAt?: Date;
    mode?: 'SANDBOX' | 'PROFESSIONAL';
  },
): Promise<EffectivePolicyContext> {
  if (!isValidBusinessDate(options.valueDate)) {
    throw new Error('NIDHI_INVALID_BUSINESS_DATE');
  }
  const valueDate = options.valueDate;
  const valDateObj = parseBusinessDateUtc(valueDate);
  const knowledgeAt = options.knowledgeAt ?? new Date();
  const mode = options.mode ?? 'SANDBOX';
  const tenantScope = { tenantId: scope.tenantId, appType: scope.appType ?? NIDHI_APP_TYPE };

  const [candidatePolicies, bundles, applicabilityProfile, alertsSetting] = await Promise.all([
    db.nidhiPolicyVersion.findMany({
      where: {
        ...tenantScope,
        approval: { is: { approvedAt: { lte: knowledgeAt } } },
        appliesFrom: { lte: valDateObj },
        appliesUntil: { gt: valDateObj },
      },
      include: { approval: true },
      orderBy: [{ appliesFrom: 'desc' }, { createdAt: 'desc' }],
    }),
    db.nidhiRegulatoryBundle.findMany({
      where: {
        ...tenantScope,
        reviewStatus:
          mode === 'PROFESSIONAL'
            ? 'PUBLISHED_PROFESSIONAL'
            : { in: ['PUBLISHED_PROFESSIONAL', 'SIMULATION_REVIEWED'] },
        publishedAt: { lte: knowledgeAt },
        effectiveFrom: { lte: valDateObj },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: valDateObj } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { publishedAt: 'desc' }],
    }),
    db.nidhiCompanyApplicabilityProfile.findFirst({
      where: {
        ...tenantScope,
        approvedAt: { not: null, lte: knowledgeAt },
        effectiveFrom: { lte: valDateObj },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: valDateObj } }],
      },
      orderBy: [{ revision: 'desc' }],
    }),
    db.appSetting.findUnique({
      where: { tenantId_key: { tenantId: scope.tenantId, key: 'nidhi_source_reassessment_alerts' } },
      select: { value: true },
    }),
  ]);

  // Exclude policies revoked or rejected at or before knowledgeAt.
  const policyIds = candidatePolicies.map((p) => p.id);
  const terminalLogs = policyIds.length
    ? await db.auditLog.findMany({
        where: {
          tenantId: scope.tenantId,
          entityType: 'nidhi_policy_version',
          entityId: { in: policyIds },
          action: { in: ['nidhi_policy_version_revoked', 'nidhi_policy_version_rejected'] },
          createdAt: { lte: knowledgeAt },
        },
        select: { entityId: true, action: true },
      })
    : [];
  const excludedIds = new Set(terminalLogs.map((l) => l.entityId).filter((v): v is string => Boolean(v)));
  const activePolicies = candidatePolicies.filter((p) => !excludedIds.has(p.id));

  const ambiguousPolicyConflict = activePolicies.length > 1;
  const selectedPolicy = activePolicies.length === 1 ? activePolicies[0] : null;

  const selectedBundle =
    bundles.find((b) => b.reviewStatus === 'PUBLISHED_PROFESSIONAL') ?? bundles[0] ?? null;

  let hasPendingSourceReassessment = false;
  if (selectedPolicy && alertsSetting?.value) {
    try {
      const parsed = JSON.parse(alertsSetting.value) as Array<{
        status?: string;
        affectedPolicyIds?: string[];
      }>;
      if (Array.isArray(parsed)) {
        hasPendingSourceReassessment = parsed.some(
          (a) =>
            a.status === 'REASSESSMENT_REQUIRED' &&
            Array.isArray(a.affectedPolicyIds) &&
            a.affectedPolicyIds.includes(selectedPolicy.id),
        );
      }
    } catch {
      hasPendingSourceReassessment = false;
    }
  }

  const reasonCodes: string[] = [];
  if (ambiguousPolicyConflict) {
    reasonCodes.push('AMBIGUOUS_OVERLAPPING_POLICIES');
  }
  if (!selectedPolicy) {
    reasonCodes.push(ambiguousPolicyConflict ? 'POLICY_CONFLICT_HOLD' : 'NO_EFFECTIVE_POLICY_FOR_VALUE_DATE');
  }

  const canonicalDigest = selectedPolicy
    ? computeCanonicalPolicyDigestFromFields({
        versionCode: selectedPolicy.versionCode,
        legalEntityRef: selectedPolicy.legalEntityRef,
        legalRegime: selectedPolicy.legalRegime,
        appliesFrom: selectedPolicy.appliesFrom.toISOString().slice(0, 10),
        appliesUntil: selectedPolicy.appliesUntil.toISOString().slice(0, 10),
        sourceRegister: selectedPolicy.sourceRegister,
      })
    : null;

  const lifecycle = selectedPolicy
    ? classifyPolicyVersionLifecycle({
        versionCode: selectedPolicy.versionCode,
        legalEntityRef: selectedPolicy.legalEntityRef,
        appliesFromIso: selectedPolicy.appliesFrom.toISOString().slice(0, 10),
        appliesUntilIso: selectedPolicy.appliesUntil.toISOString().slice(0, 10),
        asOfDateIso: valueDate,
        isApproved: true,
        isRejected: false,
        isRevoked: false,
        sourceRegister: selectedPolicy.sourceRegister,
        hasPublishedProfessionalBundle: selectedBundle?.reviewStatus === 'PUBLISHED_PROFESSIONAL',
        hasPendingSourceReassessment,
        operatingStatus: applicabilityProfile?.operatingStatus ?? null,
      })
    : {
        reviewStatus: 'PENDING_REVIEW' as const,
        effectiveStatus: 'NOT_APPROVED' as const,
        operationalEligibility: 'BLOCKED' as const,
        isSyntheticTraining: false,
        reasonCodes,
      };

  const mergedReasons = Array.from(new Set([...reasonCodes, ...lifecycle.reasonCodes]));

  return {
    valueDate,
    knowledgeAt: knowledgeAt.toISOString(),
    mode,
    policy: selectedPolicy
      ? {
          id: selectedPolicy.id,
          versionCode: selectedPolicy.versionCode,
          legalEntityRef: selectedPolicy.legalEntityRef,
          legalRegime: selectedPolicy.legalRegime,
          appliesFrom: selectedPolicy.appliesFrom.toISOString().slice(0, 10),
          appliesUntil: selectedPolicy.appliesUntil.toISOString().slice(0, 10),
          approvedAt: selectedPolicy.approval?.approvedAt.toISOString() ?? null,
          canonicalDigest: canonicalDigest!,
          evidenceHash: selectedPolicy.evidenceHash,
          isSyntheticTraining: lifecycle.isSyntheticTraining,
        }
      : null,
    policyDigest: canonicalDigest,
    bundle: selectedBundle
      ? {
          id: selectedBundle.id,
          bundleCode: selectedBundle.bundleCode,
          reviewStatus: selectedBundle.reviewStatus,
          bundleDigest: selectedBundle.bundleDigest,
          effectiveFrom: selectedBundle.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: selectedBundle.effectiveTo?.toISOString().slice(0, 10) ?? null,
          clauseRevisionIdsJson: selectedBundle.clauseRevisionIdsJson,
        }
      : null,
    bundleDigest: selectedBundle?.bundleDigest ?? null,
    applicabilityProfile: applicabilityProfile
      ? {
          id: applicabilityProfile.id,
          cohort: applicabilityProfile.cohort,
          revision: applicabilityProfile.revision,
          operatingStatus: applicabilityProfile.operatingStatus,
          approvedAt: applicabilityProfile.approvedAt?.toISOString() ?? null,
          effectiveFrom: applicabilityProfile.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: applicabilityProfile.effectiveTo?.toISOString().slice(0, 10) ?? null,
        }
      : null,
    reviewStatus: lifecycle.reviewStatus,
    effectiveStatus: lifecycle.effectiveStatus,
    operationalEligibility: ambiguousPolicyConflict ? 'BLOCKED' : lifecycle.operationalEligibility,
    ambiguousPolicyConflict,
    hasPendingSourceReassessment,
    reasonCodes: mergedReasons,
  };
}
