import type { NidhiStatutoryOverride, Prisma } from '@prisma/client';
import { z } from 'zod';
import { formatBusinessDate } from '@/lib/businessTime';
import { resolveNidhiProfessionalDesignationsInTx } from '../authority';
import type { NidhiPolicyActor } from '../policyStore';
import { resolveEffectivePolicyContextInTx } from '../regulatory/effectiveContext';
import { depositMonths, depositRate, type NidhiDepositTerms } from './terms';

type Closure = NonNullable<NonNullable<NidhiDepositTerms['settlementPolicy']>['prematureClosure']>;
type Tx = Prisma.TransactionClient;
const rules = [
  'RULE_13_6_MIN_LOCK_IN', 'RULE_13_6_ZERO_INTEREST_PERIOD',
  'RULE_13_6_RATE_REDUCTION', 'RULE_13_6_PRECLOSURE_SLAB_CHART',
] as const;
const chart = z.object({
  rateInterpretation: z.literal('FINAL_ANNUAL_PCT'),
  boundaryConvention: z.literal('INCLUSIVE_LOWER_FIRST'),
  slabs: z.array(z.object({ fromMonths: depositMonths, toMonths: depositMonths, annualRatePct: depositRate }).strict()).min(1).max(120),
}).strict();

export function matchesClosureOverride(rule: string, value: unknown, terms: Closure): boolean {
  if (rule === rules[0]) return z.object({ minLockInMonths: z.literal(terms.minLockInMonths) }).strict().safeParse(value).success;
  if (rule === rules[1]) return z.object({ noInterestBeforeMonths: z.literal(terms.noInterestBeforeMonths) }).strict().safeParse(value).success;
  if (rule === rules[2]) {
    const parsed = z.object({ penaltyRateReductionPct: depositRate }).strict().safeParse(value);
    return parsed.success && parsed.data.penaltyRateReductionPct === terms.penaltyRateReductionPct;
  }
  if (rule !== rules[3]) return false;
  const parsed = chart.safeParse(value);
  if (!parsed.success || parsed.data.slabs.length !== terms.elapsedRates.length) return false;
  // Shared endpoints in the approval belong to the earlier band. Compare every payable month.
  return parsed.data.slabs.every((band, index, bands) => {
    const previous = bands[index - 1];
    const start = previous && previous.toMonths === band.fromMonths ? band.fromMonths + 1 : band.fromMonths;
    const actual = terms.elapsedRates[index];
    return (!previous || start > previous.toMonths) && start <= band.toMonths &&
      actual.fromMonths === start && actual.toMonths === band.toMonths && actual.annualRate === band.annualRatePct;
  });
}

function includesScope(list: unknown, target: string) {
  return Array.isArray(list) && (list.length === 0 || list.includes(target));
}

function covers(row: NidhiStatutoryOverride, branchId: string, versionId: string) {
  if (row.branchId !== null && row.branchId !== branchId) return false;
  if (!includesScope(row.applicableBranchesJson, branchId) || !includesScope(row.applicableProductTypesJson, 'FD')) return false;
  switch (row.scopeType) {
    case 'COMPANY': return row.scopeTargetRef === null && row.branchId === null;
    case 'BRANCH': return row.branchId === branchId && row.scopeTargetRef === branchId;
    case 'PRODUCT_VERSION': return row.scopeTargetRef === versionId;
    default: return false;
  }
}

const opinion = z.object({
  slot: z.enum(['CS_OR_LEGAL', 'CA']),
  discipline: z.enum(['CS', 'LEGAL', 'CA']),
  decision: z.literal('APPROVED'),
  opinionSupportsLegality: z.literal(true),
  evidenceHash: z.string().regex(/^[a-f0-9]{64}$/i),
  reviewerUserId: z.string().min(1),
  mode: z.literal('IN_APP_REVIEWER'),
});

async function reviewed(tx: Tx, actor: NidhiPolicyActor, row: NidhiStatutoryOverride, now: Date) {
  const slots = z.array(z.enum(['CS_OR_LEGAL', 'CA'])).safeParse(row.requiredReviewsJson);
  const reviews = z.array(opinion).safeParse(row.professionalReviewsJson);
  if (!slots.success || !reviews.success || !slots.data.includes('CS_OR_LEGAL')) return false;
  const required = new Set(slots.data);
  if (row.statutoryRuleCode === rules[1] || row.statutoryRuleCode === rules[3]) required.add('CA');
  for (const review of reviews.data) {
    const grants = await resolveNidhiProfessionalDesignationsInTx(tx, { ...actor, userId: review.reviewerUserId },
      { requireVerifiedCredential: true, now });
    const role = { CS: 'company_secretary', CA: 'chartered_accountant', LEGAL: 'legal_reviewer' } as const;
    if ((review.slot === 'CA') !== (review.discipline === 'CA') ||
        !grants.verifiedDesignations.includes(role[review.discipline])) return false;
    required.delete(review.slot);
  }
  return required.size === 0;
}

async function professionalBase(tx: Tx, actor: NidhiPolicyActor, day: string, now: Date, policyId?: string) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType };
  const context = await resolveEffectivePolicyContextInTx(tx, scope, { mode: 'PROFESSIONAL', valueDate: day, knowledgeAt: now });
  const { bundle, applicabilityProfile, policy } = context;
  if (context.reasonCodes.includes('SOURCE_ARCHIVE_PENDING') || !policy || (policyId && policy.id !== policyId) || policy.isSyntheticTraining ||
      context.operationalEligibility !== 'ELIGIBLE_PROFESSIONAL' || !applicabilityProfile ||
      bundle?.reviewStatus !== 'PUBLISHED_PROFESSIONAL' || !Array.isArray(bundle.clauseRevisionIdsJson)) return null;
  const date = new Date(day);
  const profile = await tx.nidhiCompanyApplicabilityProfile.findFirst({
    where: { ...scope, id: applicabilityProfile.id, isSyntheticTraining: false, approvedAt: { lte: now } },
    select: { id: true },
  });
  const publication = await tx.nidhiRegulatoryBundle.findFirst({
    where: { ...scope, id: bundle.id, legalRegime: policy.legalRegime }, select: { publisherId: true },
  });
  const clauses = await tx.nidhiStatutoryClauseRevision.findMany({
    where: { ...scope, id: { in: bundle.clauseRevisionIdsJson.map(String) }, clauseCode: 'WP29-CLAUSE-D-10',
      reviewStatus: 'PROFESSIONALLY_REVIEWED', reviewedAt: { lte: now }, effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: date } }] },
  });
  const [clause] = clauses;
  if (!profile || !publication?.publisherId || clauses.length !== 1 || !clause.sourceArtifactId || !clause.sourcePage?.trim() ||
      !Array.isArray(clause.applicableCohortsJson) || !clause.applicableCohortsJson.includes(applicabilityProfile.cohort)) return null;
  const source = await tx.nidhiRegulatorySourceArtifact.findFirst({
    where: { ...scope, id: clause.sourceArtifactId, sourceCode: 'SRC-2014', verificationState: 'ARCHIVED_BYTES_VERIFIED',
      reviewState: 'PROFESSIONALLY_REVIEWED', reviewedAt: { lte: now }, archiveContentEnc: { not: null }, byteLength: { gt: 0 } },
    select: { reviewerId: true, checksumSha256: true, contentType: true },
  });
  if (!source?.checksumSha256 || source.contentType?.split(';')[0].trim().toLowerCase() !== 'application/pdf') return null;
  const verified = async (userId: string | null) => (await resolveNidhiProfessionalDesignationsInTx(tx,
    { ...actor, userId: userId ?? undefined }, { requireVerifiedCredential: true, now })).verifiedDesignations;
  if (!(await verified(publication.publisherId)).includes('company_secretary')) return null;
  for (const reviewer of [source.reviewerId, clause.reviewerId]) {
    if (!(await verified(reviewer)).some(role => ['company_secretary', 'chartered_accountant', 'legal_reviewer'].includes(role))) return null;
  }
  return [policy.canonicalDigest, profile.id, bundle.bundleDigest, clause.id, source.checksumSha256];
}

export async function requireCustomFdApproval(tx: Tx, actor: NidhiPolicyActor, kind: string, versionId: string,
  closure: Closure | undefined, valueDate: string, policyId?: string) {
  if (kind !== 'FD' || closure?.policyMode !== 'CLIENT_CUSTOM_SLAB') return undefined;
  const now = new Date();
  const days = [...new Set([valueDate, formatBusinessDate(now)])].sort();
  const evidence = [];
  for (const day of days) {
    const base = await professionalBase(tx, actor, day, now, policyId);
    if (!base) throw new Error('NIDHI_CUSTOM_SLAB_SOURCE_UNVERIFIED');
    evidence.push(base);
  }
  return [...evidence, ...await overrideEvidence(tx, actor, versionId, closure, days, now)];
}

export async function customFdReadiness(tx: Tx, actor: NidhiPolicyActor, versionId: string,
  closure: Closure, valueDate: string, policyId?: string) {
  const now = new Date();
  const days = [...new Set([valueDate, formatBusinessDate(now)])].sort();
  const sources = await Promise.all(days.map(day => professionalBase(tx, actor, day, now, policyId)));
  const overrides = await overrideEvidence(tx, actor, versionId, closure, days, now).catch(error => {
    if (error instanceof Error && error.message === 'NIDHI_CUSTOM_SLAB_OVERRIDE_REQUIRED') return null;
    throw error;
  });
  return { sourceVerified: sources.every(Boolean), overridesVerified: Boolean(overrides) };
}

async function overrideEvidence(tx: Tx, actor: NidhiPolicyActor, versionId: string, closure: Closure, days: string[], now: Date) {
  const evidence = [];
  const rows = await tx.nidhiStatutoryOverride.findMany({
    where: { tenantId: actor.tenantId, appType: actor.appType, statutoryRuleCode: { in: [...rules] },
      policyCategory: 'STATUTORY_RULE', overrideType: 'STATUTORY_EXEMPTION',
      workflowStatus: 'ACTIVE', complianceStatus: 'VERIFIED_STATUTORY_EXCEPTION', liveTransactionEligible: true,
      approvedAt: { lte: now }, activatedAt: { lte: now }, revokedAt: null,
      effectiveFrom: { lte: new Date(days[0]) },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date(days[days.length - 1]) } }] },
    orderBy: { id: 'asc' },
  });
  for (const rule of rules) {
    const matches = rows.filter(row => row.statutoryRuleCode === rule && covers(row, actor.branchId, versionId));
    const [row] = matches;
    if (matches.length !== 1 || !row.authorityEvidenceHash || !row.companyAuthorityApproverId || !row.checkerApproverId ||
        row.initiatorId === row.checkerApproverId || !matchesClosureOverride(rule, row.proposedOverrideValueJson, closure) ||
        !(await reviewed(tx, actor, row, now))) {
      throw new Error('NIDHI_CUSTOM_SLAB_OVERRIDE_REQUIRED');
    }
    evidence.push([row.id, row.canonicalDigest]);
  }
  return evidence;
}
