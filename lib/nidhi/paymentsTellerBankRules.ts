import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from './approvalIntent';

const BankDecimal = Prisma.Decimal.clone({ precision: 34 });

export const nidhiIfscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function maskBankAccountNumber(accountNumber: string): string {
  const clean = accountNumber.replace(/\s+/g, '');
  if (clean.length <= 4) return 'XXXX';
  return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export const bankAccountRegisterSchema = z.object({
  ownerType: z.enum(['HOUSE_BANK', 'MEMBER_BENEFICIARY']),
  customerId: nidhiReference.optional(),
  bankName: z.string().trim().min(2).max(120),
  branchName: z.string().trim().min(2).max(120),
  ifscCode: z.string().trim().toUpperCase().regex(nidhiIfscRegex, 'NIDHI_INVALID_IFSC'),
  accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'NIDHI_INVALID_ACCOUNT_NUMBER'),
  accountHolderName: z.string().trim().min(2).max(120),
  ownershipEvidenceHash: nidhiEvidenceHash,
  ledgerAccountId: nidhiReference.optional(),
  effectiveFrom: z.iso.date().optional(),
}).strict();

export const cashTransferSchema = z.object({
  transferRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  direction: z.enum(['VAULT_TO_DRAWER', 'DRAWER_TO_VAULT']),
  fromHolderId: nidhiReference,
  toHolderId: nidhiReference,
  amount: nidhiMoney,
  businessDate: z.iso.date(),
  notes: z.string().trim().min(3).max(255),
}).strict().refine(
  (v) => v.fromHolderId !== v.toHolderId,
  { message: 'NIDHI_CASH_TRANSFER_SELF_DENIED' },
);

export const manualBankMatchSchema = z.object({
  lineId: nidhiReference,
  targetType: z.enum(['LOAN_REPAYMENT', 'DEPOSIT_FUNDING', 'BANK_CHARGE', 'EXCEPTION_ITEM']),
  targetRef: z.string().trim().min(2).max(128),
  reason: z.string().trim().min(4).max(255),
}).strict();

export const bankReconCloseSchema = z.object({
  bankAccountId: nidhiReference,
  periodEndDate: z.iso.date(),
  openingBalance: nidhiMoney,
  matchedCredits: nidhiMoney,
  matchedDebits: nidhiMoney,
  statementEndingBalance: nidhiMoney,
  unmatchedLineIds: z.array(nidhiReference).default([]),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export function computeBankReconciliationBalance(input: {
  openingBalance: string;
  matchedCredits: string;
  matchedDebits: string;
  statementEndingBalance: string;
}) {
  const opening = new BankDecimal(input.openingBalance);
  const credits = new BankDecimal(input.matchedCredits);
  const debits = new BankDecimal(input.matchedDebits);
  const statementEnd = new BankDecimal(input.statementEndingBalance);
  const computedEndingBalance = opening.plus(credits).minus(debits).toDecimalPlaces(2, BankDecimal.ROUND_HALF_UP);
  const variance = statementEnd.minus(computedEndingBalance).toDecimalPlaces(2, BankDecimal.ROUND_HALF_UP);
  const reconHash = createHash('sha256')
    .update(
      JSON.stringify([
        opening.toFixed(2),
        credits.toFixed(2),
        debits.toFixed(2),
        computedEndingBalance.toFixed(2),
        statementEnd.toFixed(2),
      ]),
    )
    .digest('hex');

  return {
    openingBalance: opening.toFixed(2),
    matchedCredits: credits.toFixed(2),
    matchedDebits: debits.toFixed(2),
    computedEndingBalance: computedEndingBalance.toFixed(2),
    statementEndingBalance: statementEnd.toFixed(2),
    variance: variance.toFixed(2),
    balanced: variance.eq(0),
    reconHash,
  };
}
