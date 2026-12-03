import { Prisma } from '@prisma/client';

type JournalLineInput = { accountId?: unknown; debit?: unknown; credit?: unknown };

export function validateManualJournalLines(lines: unknown, posting: boolean): string | null {
  if (!Array.isArray(lines)) return 'invalid_lines';
  let debitCents = 0;
  let creditCents = 0;
  let meaningful = 0;
  for (const line of lines as JournalLineInput[]) {
    if (!line || typeof line.accountId !== 'string' || !line.accountId) return 'invalid_lines';
    if ((line.debit != null && typeof line.debit !== 'number') ||
        (line.credit != null && typeof line.credit !== 'number')) return 'invalid_lines';
    const debit = Number(line.debit ?? 0);
    const credit = Number(line.credit ?? 0);
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0 ||
        !Number.isSafeInteger(Math.round(debit * 100)) || !Number.isSafeInteger(Math.round(credit * 100)) ||
        Math.abs(debit * 100 - Math.round(debit * 100)) > 0.00001 ||
        Math.abs(credit * 100 - Math.round(credit * 100)) > 0.00001 ||
        (debit > 0 && credit > 0)) return 'invalid_lines';
    debitCents += Math.round(debit * 100);
    creditCents += Math.round(credit * 100);
    if (debit > 0 || credit > 0) meaningful++;
  }
  if (!posting) return null;
  if (meaningful < 2) return 'min_lines';
  if (debitCents === 0) return 'empty_entry';
  if (debitCents !== creditCents) return 'not_balanced';
  return null;
}

const journalAmountPattern = /^(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,2})?$/;
const maxJournalAmount = new Prisma.Decimal('9999999999999999.99');

function parseJournalAmount(value: unknown): Prisma.Decimal {
  if (typeof value !== 'string' || value.length > 19 || value !== value.trim() ||
      !journalAmountPattern.test(value)) {
    throw new Error('INVALID_JOURNAL_AMOUNT');
  }
  return new Prisma.Decimal(value);
}

/** Validates fixed-precision lines before they can reach the DECIMAL(18,2) journal. */
export function prepareDecimalJournal(lines: unknown) {
  if (!Array.isArray(lines) || lines.length < 2) throw new Error('INVALID_JOURNAL_LINES');

  let totalDebit = new Prisma.Decimal(0);
  let totalCredit = new Prisma.Decimal(0);
  const journalLines = [];
  for (const line of lines as JournalLineInput[]) {
    if (!line || typeof line.accountId !== 'string' || !line.accountId || line.accountId !== line.accountId.trim()) {
      throw new Error('INVALID_JOURNAL_LINES');
    }
    const debit = parseJournalAmount(line.debit);
    const credit = parseJournalAmount(line.credit);
    if (debit.isZero() === credit.isZero()) throw new Error('INVALID_JOURNAL_SIDES');
    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
    if (totalDebit.gt(maxJournalAmount) || totalCredit.gt(maxJournalAmount)) {
      throw new Error('JOURNAL_TOTAL_OVERFLOW');
    }
    journalLines.push({ accountId: line.accountId, debit, credit });
  }
  if (!totalDebit.eq(totalCredit)) throw new Error('UNBALANCED_JOURNAL');
  return { lines: journalLines, totalDebit, totalCredit };
}

type JournalScope = { tenantId: string; appType: string; branchId: string };
type ReversalSource = {
  id: string;
  tenantId: string;
  appType: string | null;
  branchId: string | null;
  status: string;
  sourceType: string;
  reversedById: string | null;
  totalDebit: Prisma.Decimal;
  totalCredit: Prisma.Decimal;
  lines: readonly { accountId: string; debit: Prisma.Decimal; credit: Prisma.Decimal }[];
};

/** Prepares a reversal from a scoped posted source. The caller owns authorization and persistence. */
export function prepareDecimalJournalReversal(scope: JournalScope, original: ReversalSource) {
  if (!scope.branchId || original.tenantId !== scope.tenantId ||
      original.appType !== scope.appType || original.branchId !== scope.branchId) {
    throw new Error('JOURNAL_REVERSAL_SCOPE_MISMATCH');
  }
  if (original.status !== 'posted' || original.sourceType === 'reversal' || original.reversedById !== null) {
    throw new Error('JOURNAL_NOT_REVERSIBLE');
  }
  const plan = prepareDecimalJournal(original.lines.map(({ accountId, debit, credit }) => ({
    accountId, debit: credit.toFixed(), credit: debit.toFixed(),
  })));
  if (!original.totalDebit.eq(plan.totalCredit) || !original.totalCredit.eq(plan.totalDebit)) {
    throw new Error('JOURNAL_SOURCE_TOTAL_MISMATCH');
  }
  return { ...plan, sourceId: original.id };
}
