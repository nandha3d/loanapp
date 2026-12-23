import { z } from 'zod';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney } from '../approvalIntent';
import { DepositDecimal } from '../deposits/terms';

export const authorizedCapitalCeilingSchema = z.object({
  authorizedShares: nidhiCount,
  nominalValue: nidhiMoney,
  effectiveFrom: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
  reason: z.string().trim().min(3).max(255),
}).strict();

export type AuthorizedCapitalCeilingInput = z.infer<typeof authorizedCapitalCeilingSchema>;

export function evaluateAuthorizedCapitalCeiling(
  currentIssuedShares: number,
  requestedShares: number,
  authorizedShares: number,
): { allowed: boolean; remainingShares: number; code?: 'NIDHI_AUTHORIZED_CAPITAL_EXCEEDED' } {
  const safeIssued = Math.max(0, Math.trunc(currentIssuedShares));
  const safeRequested = Math.max(0, Math.trunc(requestedShares));
  const safeAuthorized = Math.max(0, Math.trunc(authorizedShares));
  const remainingShares = Math.max(0, safeAuthorized - safeIssued);
  if (safeIssued + safeRequested > safeAuthorized) {
    return { allowed: false, remainingShares, code: 'NIDHI_AUTHORIZED_CAPITAL_EXCEEDED' };
  }
  return { allowed: true, remainingShares };
}

export const deceasedClaimSpecialRuleSchema = z.enum(['CONTRACTED_NO_PENALTY', 'ELAPSED_NO_PENALTY']);
export type DeceasedClaimSpecialRule = z.infer<typeof deceasedClaimSpecialRuleSchema>;

export function computeDeceasedClaimInterestRate(
  contractedRatePct: string,
  elapsedRatePct: string | null,
  rule: DeceasedClaimSpecialRule = 'CONTRACTED_NO_PENALTY',
) {
  if (rule === 'ELAPSED_NO_PENALTY' && elapsedRatePct !== null && elapsedRatePct.trim() !== '') {
    return DepositDecimal.max(0, new DepositDecimal(elapsedRatePct));
  }
  return DepositDecimal.max(0, new DepositDecimal(contractedRatePct));
}

export type ActiveCertificateSlice = {
  id: string;
  allotmentId: string;
  serialNumber: string;
  distinctiveFrom: number;
  distinctiveTo: number;
  shareCount: number;
};

export type CertificateSplitPlan = {
  updates: Array<{ id: string; status: 'TRANSFERRED' | 'SUPERSEDED' | 'TRANSMITTED' | 'REDEEMED' }>;
  transfereeCerts: Array<{
    allotmentId: string;
    serialNumber: string;
    distinctiveFrom: number;
    distinctiveTo: number;
    shareCount: number;
  }>;
  transferorRemainder?: {
    allotmentId: string;
    serialNumber: string;
    distinctiveFrom: number;
    distinctiveTo: number;
    shareCount: number;
    supersedesId: string;
  };
};

export function planCertificateSplit(
  activeCerts: readonly ActiveCertificateSlice[],
  transferShares: number,
  transferId: string,
  fullConsumeStatus: 'TRANSFERRED' | 'TRANSMITTED' | 'REDEEMED' = 'TRANSFERRED',
): CertificateSplitPlan {
  if (!Number.isInteger(transferShares) || transferShares <= 0) {
    throw new Error('NIDHI_SHARE_TRANSFER_INVALID');
  }
  const ordered = [...activeCerts].sort((a, b) =>
    a.distinctiveFrom !== b.distinctiveFrom
      ? a.distinctiveFrom - b.distinctiveFrom
      : a.id.localeCompare(b.id),
  );
  for (let index = 0; index < ordered.length; index++) {
    const cert = ordered[index];
    if (!Number.isSafeInteger(cert.distinctiveFrom) || cert.distinctiveFrom <= 0 ||
        !Number.isSafeInteger(cert.distinctiveTo) || cert.distinctiveTo < cert.distinctiveFrom ||
        cert.shareCount !== cert.distinctiveTo - cert.distinctiveFrom + 1 ||
        (index > 0 && ordered[index - 1].distinctiveTo >= cert.distinctiveFrom)) {
      throw new Error('NIDHI_SHARE_CERTIFICATE_RANGE_CONFLICT');
    }
  }
  const totalAvailable = ordered.reduce((sum, cert) => sum + cert.shareCount, 0);
  if (totalAvailable < transferShares) {
    throw new Error('NIDHI_SHARE_CERTIFICATE_INSUFFICIENT');
  }

  const refTag = transferId.replace(/[^a-zA-Z0-9]/g, '').slice(-10) || 'xfer';
  let remaining = transferShares;
  let seq = 1;
  const updates: CertificateSplitPlan['updates'] = [];
  const transfereeCerts: CertificateSplitPlan['transfereeCerts'] = [];
  let transferorRemainder: CertificateSplitPlan['transferorRemainder'];

  for (const cert of ordered) {
    if (remaining <= 0) break;
    if (cert.shareCount <= remaining) {
      updates.push({ id: cert.id, status: fullConsumeStatus });
      transfereeCerts.push({
        allotmentId: cert.allotmentId,
        serialNumber: `${cert.serialNumber.slice(0, 28)}-${fullConsumeStatus === 'TRANSMITTED' ? 'TM' : 'TR'}-${refTag}-${seq++}`.slice(0, 64),
        distinctiveFrom: cert.distinctiveFrom,
        distinctiveTo: cert.distinctiveTo,
        shareCount: cert.shareCount,
      });
      remaining -= cert.shareCount;
    } else {
      const splitPoint = cert.distinctiveFrom + remaining - 1;
      updates.push({ id: cert.id, status: 'SUPERSEDED' });
      transfereeCerts.push({
        allotmentId: cert.allotmentId,
        serialNumber: `${cert.serialNumber.slice(0, 28)}-${fullConsumeStatus === 'TRANSMITTED' ? 'TM' : 'TR'}-${refTag}-${seq++}`.slice(0, 64),
        distinctiveFrom: cert.distinctiveFrom,
        distinctiveTo: splitPoint,
        shareCount: remaining,
      });
      transferorRemainder = {
        allotmentId: cert.allotmentId,
        serialNumber: `${cert.serialNumber.slice(0, 28)}-RM-${refTag}-${seq++}`.slice(0, 64),
        distinctiveFrom: splitPoint + 1,
        distinctiveTo: cert.distinctiveTo,
        shareCount: cert.shareCount - remaining,
        supersedesId: cert.id,
      };
      remaining = 0;
    }
  }

  return { updates, transfereeCerts, transferorRemainder };
}
