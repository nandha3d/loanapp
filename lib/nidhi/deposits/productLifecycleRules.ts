import { createHash } from 'node:crypto';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { DepositDecimal, depositMonths, depositRate } from './terms';

export const productRetirementSchema = z.object({
  entityKind: z.enum(['DEPOSIT', 'LOAN']),
  targetId: nidhiReference,
  effectiveFrom: z.iso.date(),
  reason: z.string().trim().min(3).max(255),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export const loanSecurityTypeSchema = z.enum([
  'GOLD_ORNAMENTS',
  'PROPERTY_MORTGAGE',
  'FD_LIEN',
  'GOVT_SECURITIES',
]);

export const LOAN_SECURITY_LTV_CAPS: Record<z.infer<typeof loanSecurityTypeSchema>, number> = {
  GOLD_ORNAMENTS: 80,
  PROPERTY_MORTGAGE: 50,
  FD_LIEN: 75,
  GOVT_SECURITIES: 80,
};

const loanSchemeBaseFields = z.object({
  code: nidhiReference,
  versionCode: nidhiReference,
  securityType: loanSecurityTypeSchema,
  calculationRule: z.literal('REDUCING_BALANCE'),
  annualRatePct: depositRate,
  maxLtvPct: depositRate,
  minTenureMonths: depositMonths,
  maxTenureMonths: depositMonths,
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date(),
});

function isValidLoanSchemeRefinement(s: z.infer<typeof loanSchemeBaseFields>) {
  return (
    s.effectiveFrom < s.effectiveTo &&
    s.minTenureMonths <= s.maxTenureMonths &&
    new DepositDecimal(s.maxLtvPct).lte(LOAN_SECURITY_LTV_CAPS[s.securityType])
  );
}

export const loanSchemeInputSchema = loanSchemeBaseFields.extend({
  evidenceHash: nidhiEvidenceHash,
}).strict().refine(isValidLoanSchemeRefinement, { message: 'NIDHI_LOAN_SCHEME_RULE_INVALID' });

export const loanSchemeOptionalEvidenceSchema = loanSchemeBaseFields.extend({
  evidenceHash: nidhiEvidenceHash.optional(),
}).strict().refine(isValidLoanSchemeRefinement, { message: 'NIDHI_LOAN_SCHEME_RULE_INVALID' });

export const proposeLoanSchemeFlatSchema = loanSchemeBaseFields.extend({
  command: z.literal('proposeLoanScheme'),
  evidenceHash: nidhiEvidenceHash.optional(),
  evidenceArtifactId: nidhiReference.optional(),
}).strict().refine(isValidLoanSchemeRefinement, { message: 'NIDHI_LOAN_SCHEME_RULE_INVALID' });

export type LoanSchemeInput = z.infer<typeof loanSchemeInputSchema>;

export function checkEffectiveWindowOverlap(
  existingWindows: readonly { id: string; effectiveFrom: string; effectiveTo: string }[],
  candidate: { id?: string; effectiveFrom: string; effectiveTo: string },
): boolean {
  return existingWindows.some(
    (w) =>
      w.id !== candidate.id &&
      w.effectiveFrom < candidate.effectiveTo &&
      w.effectiveTo > candidate.effectiveFrom,
  );
}

export function evaluateQuoteValidity(
  quoteDateIso: string,
  effectiveFromIso: string,
  effectiveToIso: string,
  isRetired: boolean,
): { valid: boolean; expiresAt: string; code?: 'NIDHI_PRODUCT_RETIRED' | 'NIDHI_PRODUCT_EXPIRED' } {
  const expiresAt = `${quoteDateIso}T23:59:59.999Z`;
  if (isRetired) {
    return { valid: false, expiresAt, code: 'NIDHI_PRODUCT_RETIRED' };
  }
  if (quoteDateIso < effectiveFromIso || quoteDateIso >= effectiveToIso) {
    return { valid: false, expiresAt, code: 'NIDHI_PRODUCT_EXPIRED' };
  }
  return { valid: true, expiresAt };
}

export function buildFdCertificatePayload(input: {
  accountId: string;
  accountNumber: string;
  memberNumber: string;
  memberName: string;
  productCode: string;
  versionCode: string;
  principal: string;
  annualRate: string;
  openedOn: string;
  maturityDate: string;
  calculation: string;
  serialNumber: string;
  reprintCount: number;
  amendedFromSerial: string | null;
}) {
  const disclosures = 'NON_TRANSFERABLE_NIDHI_DEPOSIT_CONTRACT; SUBJECT_TO_NIDHI_RULES_2014';
  const artifactHash = createHash('sha256')
    .update(
      JSON.stringify([
        input.accountId,
        input.accountNumber,
        input.productCode,
        input.versionCode,
        input.principal,
        input.annualRate,
        input.openedOn,
        input.maturityDate,
        input.serialNumber,
        input.amendedFromSerial,
      ]),
    )
    .digest('hex');

  return {
    ...input,
    disclosures,
    artifactHash,
  };
}

export function evaluateRdInstallmentStatus(input: {
  dueDateIso: string;
  amount: string;
  paidAmount: string;
  businessDateIso: string;
  graceDays?: number;
  lateFeeRatePct?: string;
}) {
  const scheduled = new DepositDecimal(input.amount);
  const paid = new DepositDecimal(input.paidAmount);
  const remaining = DepositDecimal.max(0, scheduled.minus(paid));

  if (remaining.eq(0)) {
    return {
      status: 'PAID' as const,
      unpaidAmount: '0.00',
      overdueDays: 0,
      suggestedLateFee: '0.00',
    };
  }

  const dueMs = Date.parse(`${input.dueDateIso}T00:00:00.000Z`);
  const bizMs = Date.parse(`${input.businessDateIso}T00:00:00.000Z`);
  const diffDays = Math.floor((bizMs - dueMs) / 86_400_000);
  const grace = Math.max(0, input.graceDays ?? 0);

  if (diffDays < 0) {
    return {
      status: 'UPCOMING' as const,
      unpaidAmount: remaining.toFixed(2),
      overdueDays: 0,
      suggestedLateFee: '0.00',
    };
  }

  if (diffDays <= grace) {
    return {
      status: 'DUE' as const,
      unpaidAmount: remaining.toFixed(2),
      overdueDays: 0,
      suggestedLateFee: '0.00',
    };
  }

  const ratePct = new DepositDecimal(input.lateFeeRatePct ?? '0');
  const suggestedLateFee = remaining
    .times(ratePct)
    .div(100)
    .toDecimalPlaces(2, DepositDecimal.ROUND_HALF_UP)
    .toFixed(2);

  return {
    status: 'OVERDUE' as const,
    unpaidAmount: remaining.toFixed(2),
    overdueDays: diffDays,
    suggestedLateFee,
  };
}

export const rdRescheduleSchema = z.object({
  accountId: nidhiReference,
  shiftDays: z.number().int().min(1).max(180),
  reason: z.string().trim().min(3).max(255),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export const rejectSettlementSchema = z.object({
  settlementId: nidhiReference,
  reason: z.string().trim().min(3).max(255),
}).strict();

export const fdLienOperationSchema = z.object({
  accountId: nidhiReference,
  referenceId: nidhiReference,
  amount: nidhiMoney,
  reason: z.string().trim().min(3).max(255),
}).strict();
