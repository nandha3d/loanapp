import { formatBusinessDate } from '@/lib/businessTime';

export type KycDocumentType = 'PAN' | 'AADHAAR' | 'PASSPORT' | 'DRIVING_LICENSE' | 'VOTER_ID';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const AADHAAR_REGEX = /^(?:\d{4}|\d{12})$/;
const PASSPORT_REGEX = /^[A-Z][0-9]{7}$/;
const GENERIC_DOC_REGEX = /^[A-Z0-9/-]{6,40}$/;

/**
 * Validates KYC document format and expiry date on the server.
 * Note: format validation does NOT claim electronic UIDAI/NSDL authenticity verification.
 */
export function validateKycDocumentFormat(input: {
  documentType: string;
  documentNumber: string;
  expiryDate?: string | null;
  asOfDate?: string;
}): { normalizedType: string; normalizedNumber: string } {
  const normalizedType = input.documentType.trim().toUpperCase();
  const normalizedNumber = input.documentNumber.trim().toUpperCase().replace(/\s+/g, '');
  const today = input.asOfDate ?? formatBusinessDate(new Date());

  if (!normalizedType || !normalizedNumber) {
    throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
  }

  if (normalizedType === 'PAN') {
    if (!PAN_REGEX.test(normalizedNumber)) {
      throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
    }
  } else if (normalizedType === 'AADHAAR' || normalizedType === 'AADHAAR_LAST4') {
    if (!AADHAAR_REGEX.test(normalizedNumber)) {
      throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
    }
  } else if (normalizedType === 'PASSPORT') {
    if (!PASSPORT_REGEX.test(normalizedNumber)) {
      throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
    }
    if (!input.expiryDate) {
      throw new Error('NIDHI_KYC_DOC_EXPIRY_REQUIRED');
    }
  } else if (!GENERIC_DOC_REGEX.test(normalizedNumber)) {
    throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
  }

  if (input.expiryDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate) || input.expiryDate <= today) {
      throw new Error('NIDHI_KYC_DOC_EXPIRED');
    }
  }

  return { normalizedType, normalizedNumber };
}

/**
 * Flags legacy verified KYC records that lack encrypted supporting evidence
 * without mutating or deleting historical audit records.
 */
export function isLegacyKycMissingEvidence(kycStatus: string, evidenceCount: number): boolean {
  return kycStatus === 'verified' && evidenceCount === 0;
}
