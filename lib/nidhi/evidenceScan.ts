import { createHash } from 'node:crypto';
import prisma from '@/lib/db';

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export type EvidenceScanResult =
  | { clean: true; scanner: string; sha256: string; scannedAt: string }
  | { clean: false; scanner: string; sha256: string; threatName: string; scannedAt: string };

const PDF_ACTIVE_PATTERNS = [/\/JavaScript\b/i, /\/JS\b/, /\/Launch\b/i, /\/OpenAction\b/i, /\/EmbeddedFile\b/i];
const SCRIPT_PATTERNS = [/<script[\s>]/i, /<\?php/i, /javascript:/i];

/**
 * Deterministic malware & active-content scanner for uploaded binary evidence.
 * Rejects EICAR signatures, embedded executables, script tags, and active PDF actions.
 */
export function scanEvidencePayload(content: Buffer, mimeType: string): EvidenceScanResult {
  const sha256 = createHash('sha256').update(content).digest('hex');
  const scannedAt = new Date().toISOString();
  const scanner = 'nidhi-builtin-av-v1';

  const ascii = content.toString('latin1');
  if (ascii.includes(EICAR_SIGNATURE)) {
    return { clean: false, scanner, sha256, threatName: 'EICAR-Test-Signature', scannedAt };
  }
  if (content.length >= 2 && content[0] === 0x4d && content[1] === 0x5a) {
    return { clean: false, scanner, sha256, threatName: 'PE-Executable-Header', scannedAt };
  }
  if (content.length >= 4 && content.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) {
    return { clean: false, scanner, sha256, threatName: 'ELF-Executable-Header', scannedAt };
  }
  for (const pattern of SCRIPT_PATTERNS) {
    if (pattern.test(ascii)) {
      return { clean: false, scanner, sha256, threatName: 'Embedded-Script-Payload', scannedAt };
    }
  }
  if (mimeType === 'application/pdf') {
    for (const pattern of PDF_ACTIVE_PATTERNS) {
      if (pattern.test(ascii)) {
        return { clean: false, scanner, sha256, threatName: 'PDF-Active-Content', scannedAt };
      }
    }
  }
  return { clean: true, scanner, sha256, scannedAt };
}

/**
 * Scans uploaded evidence and persists an isolated quarantine + audit record on threat detection.
 */
export async function scanAndQuarantineEvidence(
  scope: { tenantId: string; appType: string; branchId: string; category: string; subjectRef: string },
  uploadedById: string | null,
  content: Buffer,
  mimeType: string,
) {
  const result = scanEvidencePayload(content, mimeType);
  if (result.clean) return result;

  await prisma.$transaction(async (tx) => {
    const key = `nidhi_quarantine:${result.sha256.slice(0, 24)}`;
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: scope.tenantId, key } },
      create: {
        tenantId: scope.tenantId,
        key,
        value: JSON.stringify({
          ...scope,
          mimeType,
          sizeBytes: content.length,
          sha256: result.sha256,
          threatName: result.threatName,
          scanner: result.scanner,
          quarantinedAt: result.scannedAt,
        }),
        group: 'nidhi_evidence_quarantine',
      },
      update: {
        value: JSON.stringify({
          ...scope,
          mimeType,
          sizeBytes: content.length,
          sha256: result.sha256,
          threatName: result.threatName,
          scanner: result.scanner,
          quarantinedAt: result.scannedAt,
        }),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: scope.tenantId,
        userId: uploadedById,
        action: 'nidhi_evidence_quarantined',
        entityType: `nidhi_evidence_${scope.category.toLowerCase()}`,
        entityId: scope.subjectRef,
        newValue: JSON.stringify({
          appType: scope.appType,
          branchId: scope.branchId,
          sha256: result.sha256,
          threatName: result.threatName,
          scanner: result.scanner,
        }),
      },
    });
  });

  throw new Error('NIDHI_EVIDENCE_MALWARE_DETECTED');
}
