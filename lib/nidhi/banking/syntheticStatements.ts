import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { assertCurrentNidhiLedgerMaker, lockSandboxLedger, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import type { NidhiPolicyActor } from '@/lib/nidhi/policyStore';
import prisma from '@/lib/db';

export const syntheticBankStatementInput = z.object({
  bankAccountId: nidhiReference,
  from: z.iso.date(),
  to: z.iso.date(),
  openingBalance: nidhiMoney,
  closingBalance: nidhiMoney,
  csv: z.string().min(1).max(80_000),
}).strict();

const statementLine = z.tuple([z.iso.date(), nidhiReference, nidhiMoney, nidhiMoney]);
type StatementRow = { day: string; reference: string; debit: string; credit: string };

function syntheticStatementHash(payload: {
  bankAccountId: string; from: string; to: string; openingBalance: string; closingBalance: string; rows: StatementRow[];
}) {
  const rows = payload.rows.toSorted((left, right) => left.day.localeCompare(right.day) || left.reference.localeCompare(right.reference));
  return createHash('sha256').update(JSON.stringify({ ...payload, rows })).digest('hex');
}

function parseSyntheticStatement(input: z.infer<typeof syntheticBankStatementInput>) {
  const from = sandboxLedgerBusinessDay(input.from);
  const to = sandboxLedgerBusinessDay(input.to);
  const [header, ...lines] = input.csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  if (header !== 'date,reference,debit,credit' || lines.length < 1 || lines.length > 500 || from > to) {
    throw new Error('NIDHI_BANK_STATEMENT_FORMAT');
  }
  const refs = new Set<string>();
  let balance = new Prisma.Decimal(input.openingBalance);
  const rows = lines.map((line) => {
    const row = statementLine.safeParse(line.split(','));
    if (!row.success) throw new Error('NIDHI_BANK_STATEMENT_FORMAT');
    const [day, reference, debit, credit] = row.data;
    const left = new Prisma.Decimal(debit);
    const right = new Prisma.Decimal(credit);
    if (day < input.from || day > input.to || refs.has(reference.toLowerCase()) || left.gt(0) === right.gt(0)) {
      throw new Error('NIDHI_BANK_STATEMENT_ROW');
    }
    refs.add(reference.toLowerCase());
    balance = balance.minus(left).plus(right);
    return { day, reference, debit: left.toFixed(2), credit: right.toFixed(2) };
  });
  if (!balance.eq(input.closingBalance)) throw new Error('NIDHI_BANK_STATEMENT_BALANCE');
  const openingBalance = new Prisma.Decimal(input.openingBalance).toFixed(2);
  const closingBalance = balance.toFixed(2);
  const fileHash = syntheticStatementHash({
    bankAccountId: input.bankAccountId, from: input.from, to: input.to, openingBalance, closingBalance, rows,
  });
  return { from, to, rows, openingBalance, closingBalance, fileHash };
}

export function previewNidhiSyntheticStatement(actor: NidhiPolicyActor, input: z.infer<typeof syntheticBankStatementInput>) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const account = await tx.bankAccount.findFirst({
      where: bankAccountScope(actor, input.bankAccountId), select: { id: true },
    });
    if (!account) throw new Error('NIDHI_BANK_ACCOUNT_NOT_FOUND');
    return parseSyntheticStatement(input);
  });
}

function bankAccountScope(actor: NidhiPolicyActor, id?: string) {
  return { id, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, isActive: true };
}

export function stageNidhiSyntheticStatement(
  actor: NidhiPolicyActor, input: z.infer<typeof syntheticBankStatementInput>, expectedHash: string,
) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const parsed = parseSyntheticStatement(input);
    if (parsed.fileHash !== expectedHash) throw new Error('NIDHI_BANK_STATEMENT_CHANGED');
    const account = await tx.bankAccount.findFirst({
      where: bankAccountScope(actor, input.bankAccountId), select: { id: true },
    });
    if (!account) throw new Error('NIDHI_BANK_ACCOUNT_NOT_FOUND');
    const prior = await tx.bankStatement.findFirst({
      where: { bankAccountId: account.id, statementFrom: { lte: parsed.to }, statementTo: { gte: parsed.from } },
    });
    if (prior) {
      if (prior.fileHash === parsed.fileHash && prior.importedById === actor.userId) return prior;
      throw new Error('NIDHI_BANK_STATEMENT_OVERLAP');
    }
    return tx.bankStatement.create({
      data: {
        bankAccountId: account.id, fileName: `synthetic-${input.from}-${input.to}.csv`, fileFormat: 'nidhi_synthetic_csv',
        fileHash: parsed.fileHash, statementFrom: parsed.from, statementTo: parsed.to,
        openingBalance: parsed.openingBalance, closingBalance: parsed.closingBalance,
        status: 'staged', importedById: actor.userId,
        lines: { create: parsed.rows.map((row) => ({
          postingDate: sandboxLedgerBusinessDay(row.day), reference: row.reference,
          debit: row.debit, credit: row.credit, status: 'staged', description: row.reference,
        })) },
      },
    });
  });
}

export function confirmNidhiSyntheticStatement(actor: NidhiPolicyActor, statementId: string, expectedHash: string) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const statement = await tx.bankStatement.findFirst({
      where: { id: statementId, bankAccount: bankAccountScope(actor), fileFormat: 'nidhi_synthetic_csv' },
      include: { lines: { orderBy: { id: 'asc' } } },
    });
    if (!statement || statement.fileHash !== expectedHash) throw new Error('NIDHI_BANK_STATEMENT_CHANGED');
    if (statement.importedById === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    if (statement.status === 'imported') return statement;
    if (statement.status !== 'staged' || !statement.lines.length ||
        statement.lines.some((line) => line.status !== 'staged' || line.matchedJournalLineId)) {
      throw new Error('NIDHI_BANK_STATEMENT_STATE');
    }
    await assertCurrentNidhiLedgerMaker(tx, actor, statement.importedById);
    const actualHash = syntheticStatementHash({
      bankAccountId: statement.bankAccountId, from: statement.statementFrom.toISOString().slice(0, 10),
      to: statement.statementTo.toISOString().slice(0, 10), openingBalance: statement.openingBalance.toFixed(2),
      closingBalance: statement.closingBalance.toFixed(2),
      rows: statement.lines.map((line) => ({
        day: line.postingDate.toISOString().slice(0, 10), reference: line.reference ?? '',
        debit: line.debit.toFixed(2), credit: line.credit.toFixed(2),
      })),
    });
    if (actualHash !== expectedHash) throw new Error('NIDHI_BANK_STATEMENT_CHANGED');
    const result = await tx.bankStatement.updateMany({
      where: { id: statement.id, status: 'staged', fileHash: expectedHash }, data: { status: 'imported' },
    });
    if (result.count !== 1) throw new Error('NIDHI_BANK_STATEMENT_CHANGED');
    const lines = await tx.bankStatementLine.updateMany({
      where: { statementId, status: 'staged', matchedJournalLineId: null }, data: { status: 'unmatched' },
    });
    if (lines.count !== statement.lines.length) throw new Error('NIDHI_BANK_STATEMENT_CHANGED');
    await tx.auditLog.create({ data: {
      tenantId: actor.tenantId, userId: actor.userId, action: 'nidhi_synthetic_statement_confirmed',
      entityType: 'bank_statement', entityId: statement.id,
      newValue: JSON.stringify({ branchId: actor.branchId, fileHash: expectedHash, importedById: statement.importedById }),
    } });
    return { ...statement, status: 'imported' };
  });
}

export async function listNidhiSyntheticStatements(actor: NidhiPolicyActor) {
  const accounts = await prisma.bankAccount.findMany({
    where: bankAccountScope(actor),
    select: {
      id: true, name: true,
      statements: {
        where: { fileFormat: 'nidhi_synthetic_csv' },
        orderBy: { importedAt: 'desc' }, take: 20,
        select: {
          id: true, statementFrom: true, statementTo: true, fileHash: true, status: true,
          openingBalance: true, closingBalance: true, _count: { select: { lines: true } },
        },
      },
    },
  });
  return accounts.map((account) => ({
    id: account.id, name: account.name,
    statements: account.statements.map((statement) => ({
      id: statement.id, from: statement.statementFrom.toISOString().slice(0, 10),
      to: statement.statementTo.toISOString().slice(0, 10), fileHash: statement.fileHash,
      status: statement.status, lineCount: statement._count.lines,
      openingBalance: statement.openingBalance.toFixed(2), closingBalance: statement.closingBalance.toFixed(2),
    })),
  }));
}
