import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { decryptField, encryptField } from '@/lib/pii';
import { scanEvidencePayload } from '../evidenceScan';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { NIDHI_EVIDENCE_MAX_BYTES } from '../regulatoryDocRules';

const formats = [
  { mimeType: 'application/pdf', signature: Buffer.from('%PDF-'), extension: 'pdf' },
  { mimeType: 'image/png', signature: Buffer.from('89504e470d0a1a0a', 'hex'), extension: 'png' },
  { mimeType: 'image/jpeg', signature: Buffer.from('ffd8ff', 'hex'), extension: 'jpg' },
];
type ProofScope = Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'> & {
  memberProfileId: string;
  revision: string;
};

export function prepareNomineeProof(content: Buffer, mimeType: string) {
  if (!content.length || content.length > NIDHI_EVIDENCE_MAX_BYTES) throw new Error('NIDHI_NOMINEE_PROOF_SIZE_INVALID');
  const format = formats.find((entry) => entry.mimeType === mimeType);
  if (!format || content.length <= format.signature.length || !content.subarray(0, format.signature.length).equals(format.signature)) {
    throw new Error('NIDHI_NOMINEE_PROOF_FORMAT_INVALID');
  }
  const scan = scanEvidencePayload(content, format.mimeType);
  if (!scan.clean) {
    throw new Error('NIDHI_EVIDENCE_MALWARE_DETECTED');
  }
  const encryptedContent = encryptField(content.toString('base64'));
  if (!encryptedContent) throw new Error('NIDHI_NOMINEE_PROOF_STORAGE_FAILED');
  return {
    checksumSha256: createHash('sha256').update(content).digest('hex'),
    sizeBytes: content.length,
    mimeType: format.mimeType,
    encryptedContent,
  };
}

export async function storeNomineeProofInTx(
  tx: Prisma.TransactionClient, scope: ProofScope, uploadedById: string, proof: ReturnType<typeof prepareNomineeProof>,
) {
  const existing = await tx.nidhiNomineeProof.findFirst({
    where: scope,
    select: { checksumSha256: true, sizeBytes: true, mimeType: true },
  });
  if (existing) {
    if (existing.checksumSha256 !== proof.checksumSha256 || existing.sizeBytes !== proof.sizeBytes || existing.mimeType !== proof.mimeType) {
      throw new Error('NIDHI_NOMINEE_REVISION_CONFLICT');
    }
    return;
  }
  await tx.nidhiNomineeProof.create({ data: { ...scope, uploadedById, ...proof }, select: { id: true } });
  await tx.auditLog.create({
    data: {
      tenantId: scope.tenantId, userId: uploadedById, action: 'nidhi_nominee_proof_stored',
      entityType: 'nidhi_member_nominee', entityId: scope.memberProfileId,
      newValue: JSON.stringify({
        appType: scope.appType, branchId: scope.branchId, revision: scope.revision,
        checksumSha256: proof.checksumSha256, sizeBytes: proof.sizeBytes,
      }),
    },
  });
}

export function readNomineeProof(actor: NidhiPolicyActor, memberProfileId: string, revision: string) {
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, memberProfileId, revision };
    const proof = await tx.nidhiNomineeProof.findFirst({ where: scope });
    if (!proof || !await tx.nidhiMemberNominee.findFirst({
      where: { ...scope, evidenceHash: proof.checksumSha256 }, select: { id: true },
    })) throw new Error('NIDHI_NOMINEE_PROOF_NOT_FOUND');
    const format = formats.find((entry) => entry.mimeType === proof.mimeType);
    const plaintext = decryptField(proof.encryptedContent);
    const content = Buffer.from(plaintext ?? '', 'base64');
    if (!format || content.length !== proof.sizeBytes || createHash('sha256').update(content).digest('hex') !== proof.checksumSha256) {
      throw new Error('NIDHI_NOMINEE_PROOF_INTEGRITY_FAILED');
    }
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId, userId: actor.userId, action: 'nidhi_nominee_proof_downloaded',
        entityType: 'nidhi_member_nominee', entityId: memberProfileId,
        newValue: JSON.stringify({ appType: actor.appType, branchId: actor.branchId, revision }),
      },
    });
    return { content, mimeType: format.mimeType, extension: format.extension };
  });
}
