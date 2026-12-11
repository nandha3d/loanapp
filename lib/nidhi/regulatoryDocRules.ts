import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from './approvalIntent';

const RegDecimal = Prisma.Decimal.clone({ precision: 34 });

export const companyOperatingStatusSchema = z.object({
  operatingStatus: z.enum(['NOTIFIED', 'PENDING', 'REFUSED', 'WINDING_DOWN']),
  effectiveDate: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
  notes: z.string().trim().min(5).max(500),
}).strict();

export function isNewOriginationPermitted(operatingStatus: string): boolean {
  return operatingStatus === 'NOTIFIED';
}

export function evaluateBranchEligibility(input: {
  yearsProfitable: number;
  outsideState: boolean;
  permissionEvidenceHash?: string;
}) {
  if (input.yearsProfitable < 3) {
    return { eligible: false, reason: 'NIDHI_BRANCH_3YR_PROFITABILITY_REQUIRED' as const };
  }
  if (input.outsideState && !input.permissionEvidenceHash) {
    return { eligible: false, reason: 'NIDHI_BRANCH_OUTSIDE_STATE_PERMISSION_REQUIRED' as const };
  }
  return { eligible: true, reason: null };
}

export const statutoryFilingSchema = z.object({
  formCode: z.enum(['NDH-1', 'NDH-2', 'NDH-3', 'NDH-4']),
  periodRef: z.string().trim().min(3).max(64),
  dueDate: z.iso.date(),
  srnNumber: z.string().trim().min(4).max(64),
  filedDate: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
  statutoryInputId: nidhiReference.optional(),
}).strict();

export const complianceExceptionSchema = z.object({
  exceptionCode: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  ownerUserId: nidhiReference,
  dueDate: z.iso.date(),
  description: z.string().trim().min(5).max(500),
}).strict();

export const documentTemplateSchema = z.object({
  templateCode: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
  version: z.number().int().positive(),
  channel: z.enum(['PDF_RECEIPT', 'SMS', 'EMAIL', 'NOTICE']),
  locale: z.enum(['en', 'ta', 'hi', 'te', 'kn', 'ml']),
  bodyTemplate: z.string().trim().min(10).max(2000),
  disclosuresIncluded: z.boolean(),
}).strict().refine((v) => v.disclosuresIncluded, {
  message: 'NIDHI_MANDATORY_DISCLOSURES_REQUIRED',
});

export const NIDHI_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const evidenceUploadSchema = z.object({
  artifactRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg']),
  sizeBytes: z.number().int().positive().max(NIDHI_EVIDENCE_MAX_BYTES),
  checksumSha256: nidhiEvidenceHash,
  legalHold: z.boolean().default(false),
}).strict();

export const grievanceTicketSchema = z.object({
  ticketRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  customerId: nidhiReference,
  category: z.enum(['CALCULATION_DISPUTE', 'COLLECTION_CONDUCT', 'PRIVACY', 'DOCUMENTATION']),
  description: z.string().trim().min(5).max(500),
  evidenceHash: nidhiEvidenceHash.optional(),
}).strict();

export const securityIncidentSchema = z.object({
  incidentRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  severity: z.enum(['SEV1', 'SEV2', 'SEV3']),
  ownerUserId: nidhiReference,
  summary: z.string().trim().min(5).max(500),
  containmentAction: z.string().trim().min(5).max(500),
}).strict();

export function evaluatePrivacyDeletionEligibility(input: {
  hasActiveLoans: boolean;
  hasActiveDeposits: boolean;
  hasLegalHold: boolean;
}) {
  if (input.hasActiveLoans || input.hasActiveDeposits || input.hasLegalHold) {
    return { eligible: false, reason: 'NIDHI_RETENTION_HOLD_ACTIVE' as const };
  }
  return { eligible: true, reason: null };
}

export const openingBalanceRowSchema = z.object({
  accountCode: z.string().trim().min(2).max(32),
  debit: nidhiMoney,
  credit: nidhiMoney,
}).strict();

export function validateOpeningBalanceDryRun(
  rows: Array<z.infer<typeof openingBalanceRowSchema>>,
) {
  const seen = new Set<string>();
  let totalDebit = new RegDecimal(0);
  let totalCredit = new RegDecimal(0);

  for (const r of rows) {
    if (seen.has(r.accountCode)) {
      throw new Error('NIDHI_OPENING_BALANCE_DUPLICATE_ACCOUNT');
    }
    seen.add(r.accountCode);
    totalDebit = totalDebit.plus(r.debit);
    totalCredit = totalCredit.plus(r.credit);
  }
  const balanced = totalDebit.eq(totalCredit);
  if (!balanced) {
    throw new Error('NIDHI_OPENING_BALANCE_UNBALANCED');
  }
  return {
    accountCount: rows.length,
    totalDebit: totalDebit.toFixed(2),
    totalCredit: totalCredit.toFixed(2),
    balanced: true,
    dryRunHash: createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
  };
}
