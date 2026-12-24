/**
 * Pure legal notice eligibility policy (ILP-REQ-022).
 * Strictly separates general reminders & formal demand notices from statutory
 * Negotiable Instruments Act, 1881 Section 138 cheque-dishonour notices.
 *
 * [VERIFY_PRIMARY_SOURCE]: Exact statutory wording and response window days
 * must be ratified by qualified legal counsel (DEC-010) before production dispatch.
 */

export type LegalNoticeKind = 'reminder' | 'demand_notice' | 'legal_notice_138';

export interface Sec138EligibilityInput {
  hasDishonouredCheque: boolean;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bankReturnMemoRef?: string | null;
  responseWindowDays?: number | null;
}

export interface Sec138EligibilityResult {
  eligible: boolean;
  reasons: string[];
  responseWindowDays: number;
  disclaimer: string;
}

export const SEC_138_DISCLAIMER =
  'DRAFT FOR LEGAL COUNSEL REVIEW — Statutory wording and response timeline must be verified by an advocate before dispatch (DEC-010).';

export function evaluateSec138Eligibility(input: Sec138EligibilityInput): Sec138EligibilityResult {
  const reasons: string[] = [];
  if (!input.hasDishonouredCheque) {
    reasons.push('No linked dishonoured cheque record exists for this loan.');
  }
  if (!input.chequeNumber || !input.chequeNumber.trim()) {
    reasons.push('Cheque number is required.');
  }
  if (!input.chequeDate || !input.chequeDate.trim()) {
    reasons.push('Cheque date is required.');
  }
  if (!input.bankReturnMemoRef || !input.bankReturnMemoRef.trim()) {
    reasons.push('Bank return memo reference is required.');
  }

  const windowDays =
    typeof input.responseWindowDays === 'number' &&
    Number.isFinite(input.responseWindowDays) &&
    input.responseWindowDays >= 1 &&
    input.responseWindowDays <= 90
      ? Math.floor(input.responseWindowDays)
      : 15; // Configurable default pending counsel ratification (DEC-010).

  return {
    eligible: reasons.length === 0,
    reasons,
    responseWindowDays: windowDays,
    disclaimer: SEC_138_DISCLAIMER,
  };
}
