import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import { decryptField, encryptField } from '@/lib/pii';
const evidenceRefSchema = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/);
import { requireCleanEvidence } from './evidenceScan';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from './policyStore';
import { NIDHI_EVIDENCE_MAX_BYTES } from './regulatoryDocRules';

export const NIDHI_EVIDENCE_CATEGORIES = ['KYC', 'NOMINEE', 'COLLATERAL', 'DOCUMENT', 'GRIEVANCE'] as const;
export type NidhiEvidenceCategory = (typeof NIDHI_EVIDENCE_CATEGORIES)[number];

const formats = [
  { mimeType: 'application/pdf', signature: Buffer.from('%PDF-'), extension: 'pdf' },
  { mimeType: 'image/png', signature: Buffer.from('89504e470d0a1a0a', 'hex'), extension: 'png' },
  { mimeType: 'image/jpeg', signature: Buffer.from('ffd8ff', 'hex'), extension: 'jpg' },
] as const;

type EvidenceScope = Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'> & {
  category: NidhiEvidenceCategory;
  subjectRef: string;
  revision: string;
};

/**
 * Validates magic bytes and size, computes SHA-256 digest, and encrypts evidence bytes at rest.
 */
export async function prepareEncryptedEvidence(
  content: Buffer, mimeType: string, audit?: Parameters<typeof requireCleanEvidence>[2],
) {
  if (!content.length || content.length > NIDHI_EVIDENCE_MAX_BYTES) {
    throw new Error('NIDHI_EVIDENCE_SIZE_INVALID');
  }
  const format = formats.find((entry) => entry.mimeType === mimeType);
  if (!format || content.length <= format.signature.length || !content.subarray(0, format.signature.length).equals(format.signature)) {
    throw new Error('NIDHI_EVIDENCE_FORMAT_INVALID');
  }
  const scan = await requireCleanEvidence(content, format.mimeType, audit);
  const encryptedContent = encryptField(content.toString('base64'));
  if (!encryptedContent) {
    throw new Error('NIDHI_EVIDENCE_STORAGE_FAILED');
  }
  return {
    checksumSha256: scan.sha256,
    scanner: scan.scanner,
    scannedAt: scan.scannedAt,
    sizeBytes: content.length,
    mimeType: format.mimeType,
    encryptedContent,
  };
}

/**
 * Stores encrypted evidence idempotently inside the caller's transaction and writes an audit entry.
 */
export async function storeEncryptedEvidenceInTx(
  tx: Prisma.TransactionClient,
  scope: EvidenceScope,
  uploadedById: string,
  evidence: Awaited<ReturnType<typeof prepareEncryptedEvidence>>,
  legalHold = false,
  auditUserId: string | null = uploadedById,
) {
  const subjectRef = evidenceRefSchema.parse(scope.subjectRef);
  const revision = z.string().trim().min(1).max(64).parse(scope.revision);
  const scoped = {
    tenantId: scope.tenantId,
    appType: scope.appType,
    branchId: scope.branchId,
    category: scope.category,
    subjectRef,
    revision,
  };

  const existing = await tx.nidhiEncryptedEvidence.findFirst({
    where: scoped,
    select: { id: true, checksumSha256: true, sizeBytes: true, mimeType: true, legalHold: true },
  });
  if (existing) {
    if (
      existing.checksumSha256 !== evidence.checksumSha256 ||
      existing.sizeBytes !== evidence.sizeBytes ||
      existing.mimeType !== evidence.mimeType
    ) {
      throw new Error('NIDHI_EVIDENCE_REVISION_CONFLICT');
    }
    return existing;
  }

  const created = await tx.nidhiEncryptedEvidence.create({
    data: { ...scoped, uploadedById, legalHold, checksumSha256: evidence.checksumSha256,
      sizeBytes: evidence.sizeBytes, mimeType: evidence.mimeType, encryptedContent: evidence.encryptedContent },
    select: { id: true, checksumSha256: true, sizeBytes: true, mimeType: true, legalHold: true },
  });
  await tx.auditLog.create({
    data: {
      tenantId: scope.tenantId,
      userId: auditUserId,
      action: 'nidhi_encrypted_evidence_stored',
      entityType: `nidhi_evidence_${scope.category.toLowerCase()}`,
      entityId: subjectRef,
      newValue: JSON.stringify({
        appType: scope.appType,
        branchId: scope.branchId,
        category: scope.category,
        revision,
        checksumSha256: evidence.checksumSha256,
        sizeBytes: evidence.sizeBytes,
        legalHold,
      }),
    },
  });
  return created;
}

/**
 * Retrieves and decrypts branch-scoped evidence, verifying byte-length and SHA-256 integrity.
 */
export function readEncryptedEvidence(
  actor: NidhiPolicyActor,
  category: NidhiEvidenceCategory,
  subjectRef: string,
  revision: string,
) {
  const cleanRef = evidenceRefSchema.parse(subjectRef);
  const cleanRev = z.string().trim().min(1).max(64).parse(revision);
  if (category === 'KYC' && cleanRev.startsWith('onboarding-')) {
    throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
  }
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const scope = {
      tenantId: actor.tenantId,
      appType: actor.appType,
      branchId: actor.branchId,
      category,
      subjectRef: cleanRef,
      revision: cleanRev,
    };
    const row = await tx.nidhiEncryptedEvidence.findFirst({ where: scope });
    if (!row) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');

    const format = formats.find((entry) => entry.mimeType === row.mimeType);
    const plaintext = decryptField(row.encryptedContent);
    const content = Buffer.from(plaintext ?? '', 'base64');
    if (
      !format ||
      content.length !== row.sizeBytes ||
      createHash('sha256').update(content).digest('hex') !== row.checksumSha256
    ) {
      throw new Error('NIDHI_EVIDENCE_INTEGRITY_FAILED');
    }

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_encrypted_evidence_downloaded',
        entityType: `nidhi_evidence_${category.toLowerCase()}`,
        entityId: cleanRef,
        newValue: JSON.stringify({
          appType: actor.appType,
          branchId: actor.branchId,
          category,
          revision: cleanRev,
          checksumSha256: row.checksumSha256,
        }),
      },
    });

    return {
      content,
      mimeType: format.mimeType,
      extension: format.extension,
      checksumSha256: row.checksumSha256,
      legalHold: row.legalHold,
    };
  });
}

/**
 * Deletes an encrypted evidence record only when not under legal hold (used in privacy redaction tests/ops).
 */
export async function purgeEncryptedEvidenceIfAllowed(
  tx: Prisma.TransactionClient,
  scope: EvidenceScope,
  actorUserId: string,
) {
  const row = await tx.nidhiEncryptedEvidence.findFirst({
    where: scope,
    select: { id: true, legalHold: true, checksumSha256: true },
  });
  if (!row) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
  if (row.legalHold) throw new Error('NIDHI_EVIDENCE_LEGAL_HOLD_ACTIVE');
  await tx.nidhiEncryptedEvidence.delete({ where: { id: row.id } });
  await tx.auditLog.create({
    data: {
      tenantId: scope.tenantId,
      userId: actorUserId,
      action: 'nidhi_encrypted_evidence_purged',
      entityType: `nidhi_evidence_${scope.category.toLowerCase()}`,
      entityId: scope.subjectRef,
      newValue: JSON.stringify({ branchId: scope.branchId, revision: scope.revision, checksumSha256: row.checksumSha256 }),
    },
  });
}
