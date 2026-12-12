import { createHash } from 'node:crypto';
import type { Prisma, NidhiEncryptedEvidence, NidhiOnboardingDocument } from '@prisma/client';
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
  const [setting, terms] = await Promise.all([
    tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_POLICY_PREFIX + policy.id } },
      select: { value: true },
    }),
    tx.nidhiShareTerms.findFirst({
      where: { tenantId, appType, branchId, policyVersionId: policy.id, approvedAt: { lte: now } },
      select: { id: true, makerId: true, checkerId: true, minimumAge: true, minimumFdShares: true, minimumRdShares: true, nominalValue: true },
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
    termsId: terms.id, minimumAge: terms.minimumAge, minimumFdShares: terms.minimumFdShares,
    minimumRdShares: terms.minimumRdShares, nominalValue: terms.nominalValue.toFixed(2),
  };
}

export type OnboardingPolicy = NonNullable<Awaited<ReturnType<typeof loadOnboardingPolicy>>>;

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
