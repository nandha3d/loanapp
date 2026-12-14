import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { DepositDecimal } from './terms';

type Actor = NidhiPolicyActor;

export const legacyMigrationRowSchema = z.object({
  rowRef: z.string().trim().min(1).max(64),
  kind: z.enum(['FD', 'RD']),
  legacyAccountRef: z.string().trim().min(1).max(64),
  memberNumber: z.string().trim().min(1).max(64).optional(),
  maskedIdentityRef: z.string().trim().max(32).optional(),
  openingDate: z.iso.date(),
  monthlyOrOpeningAmount: nidhiMoney,
  tenureMonths: z.number().int().min(1).max(120).optional(),
  annualRatePct: z.string().trim().optional(),
  statedMaturityAmount: nidhiMoney.optional(),
  closingBalance: nidhiMoney.optional(),
  entries: z.array(z.object({
    date: z.iso.date(),
    type: z.enum(['OPENING', 'ADDITION', 'REFUND']),
    amount: nidhiMoney,
    rate: z.string().trim().optional(),
  })).optional(),
}).strict();

export const legacyMigrationInputSchema = z.object({
  batchRef: nidhiReference,
  rows: z.array(legacyMigrationRowSchema).min(1).max(200),
}).strict();

export type LegacyMigrationException = {
  rowRef: string;
  legacyAccountRef: string;
  code: string;
  message: string;
  quarantined: boolean;
};

export function evaluateLegacyMigrationRows(
  rows: Array<z.infer<typeof legacyMigrationRowSchema>>,
) {
  const exceptions: LegacyMigrationException[] = [];
  const validRows: Array<z.infer<typeof legacyMigrationRowSchema>> = [];
  const seenRefs = new Set<string>();

  for (const row of rows) {
    let rowQuarantined = false;
    const key = `${row.kind}:${row.legacyAccountRef}`;
    if (seenRefs.has(key)) {
      exceptions.push({
        rowRef: row.rowRef,
        legacyAccountRef: row.legacyAccountRef,
        code: 'DUPLICATE_LEGACY_ACCOUNT_REF',
        message: `Duplicate account reference ${row.legacyAccountRef} skipped.`,
        quarantined: true,
      });
      continue;
    }
    seenRefs.add(key);

    if (row.maskedIdentityRef && row.maskedIdentityRef.replace(/\D/g, '').length > 0 && row.maskedIdentityRef.replace(/\D/g, '').length < 12) {
      exceptions.push({
        rowRef: row.rowRef,
        legacyAccountRef: row.legacyAccountRef,
        code: 'SHORT_IDENTITY_QUARANTINED',
        message: `Identity reference length below 12 digits in ${row.rowRef}; quarantined without auto-padding.`,
        quarantined: true,
      });
      rowQuarantined = true;
    }

    if (row.kind === 'RD' && row.tenureMonths && row.statedMaturityAmount) {
      const expectedContrib = new DepositDecimal(row.monthlyOrOpeningAmount).times(row.tenureMonths);
      if (new DepositDecimal(row.statedMaturityAmount).lt(expectedContrib)) {
        exceptions.push({
          rowRef: row.rowRef,
          legacyAccountRef: row.legacyAccountRef,
          code: 'RD_STATED_MATURITY_BELOW_CONTRIBUTIONS',
          message: `Stated maturity ₹${row.statedMaturityAmount} < total scheduled contributions ₹${expectedContrib.toFixed(2)}. Quarantined for original contract verification.`,
          quarantined: true,
        });
        rowQuarantined = true;
      }
    }

    if (row.kind === 'FD' && row.entries && row.entries.length > 0) {
      let running = new DepositDecimal(0);
      let prevDate = '';
      for (const e of row.entries) {
        if (e.type === 'OPENING' || e.type === 'ADDITION') {
          running = running.plus(e.amount);
          if (e.type === 'ADDITION' && !e.rate) {
            exceptions.push({
              rowRef: row.rowRef,
              legacyAccountRef: row.legacyAccountRef,
              code: 'FD_MISSING_RATE_CARRY_FORWARD_BLOCKED',
              message: `FD addition ₹${e.amount} on ${e.date} lacks explicit interest rate; silent carry-forward blocked.`,
              quarantined: true,
            });
            rowQuarantined = true;
          }
        } else {
          running = running.minus(e.amount);
          exceptions.push({
            rowRef: row.rowRef,
            legacyAccountRef: row.legacyAccountRef,
            code: 'FD_REFUND_CHRONOLOGY_REVIEW_REQUIRED',
            message: `FD refund ₹${e.amount} on ${e.date} requires confirmation whether separate FD closure or lawful partial refund.`,
            quarantined: true,
          });
          rowQuarantined = true;
        }
        if (prevDate && e.date < prevDate) {
          exceptions.push({
            rowRef: row.rowRef,
            legacyAccountRef: row.legacyAccountRef,
            code: 'FD_CHRONOLOGY_OUT_OF_ORDER',
            message: `Entry date ${e.date} is earlier than prior entry ${prevDate}; chronology unresolved.`,
            quarantined: true,
          });
          rowQuarantined = true;
        }
        prevDate = e.date;
      }
      if (row.closingBalance && !running.eq(row.closingBalance)) {
        exceptions.push({
          rowRef: row.rowRef,
          legacyAccountRef: row.legacyAccountRef,
          code: 'FD_CLOSING_BALANCE_MISMATCH',
          message: `Computed closing ₹${running.toFixed(2)} != stated ₹${row.closingBalance}.`,
          quarantined: true,
        });
        rowQuarantined = true;
      }
    }

    if (!rowQuarantined) {
      validRows.push(row);
    }
  }

  return { validRows, exceptions };
}

export function buildAnonymizedSourceWorkbookMigrationFixture() {
  return {
    batchRef: `mig-workbook-${Date.now().toString(36)}`,
    rows: [
      {
        rowRef: 'Deposit!A6:D8 (anonymized)',
        kind: 'FD' as const,
        legacyAccountRef: 'LEG-FD-01A',
        openingDate: '2026-04-02',
        monthlyOrOpeningAmount: '195500.00',
        tenureMonths: 12,
        annualRatePct: '10.25',
      },
      {
        rowRef: 'Deposit!A19:D25 (anonymized)',
        kind: 'FD' as const,
        legacyAccountRef: 'LEG-FD-03',
        openingDate: '2026-04-03',
        monthlyOrOpeningAmount: '650000.00',
        closingBalance: '500000.00',
        entries: [
          { date: '2026-04-03', type: 'OPENING' as const, amount: '650000.00', rate: '10.25' },
          { date: '2026-09-16', type: 'REFUND' as const, amount: '100000.00' },
          { date: '2026-01-17', type: 'ADDITION' as const, amount: '50000.00' },
          { date: '2026-10-27', type: 'REFUND' as const, amount: '100000.00' },
        ],
      },
      {
        rowRef: 'RECURRING!Row4 (anonymized)',
        kind: 'RD' as const,
        legacyAccountRef: '101/2025',
        openingDate: '2025-10-10',
        monthlyOrOpeningAmount: '15000.00',
        tenureMonths: 12,
        annualRatePct: '9.00',
        statedMaturityAmount: '189000.00',
      },
      {
        rowRef: 'RECURRING!Row10 (anonymized)',
        kind: 'RD' as const,
        legacyAccountRef: '46/2026',
        openingDate: '2026-01-09',
        monthlyOrOpeningAmount: '50000.00',
        tenureMonths: 36,
        annualRatePct: '11.00',
        statedMaturityAmount: '213700.00',
      },
    ],
  };
}

export function dryRunLegacyDepositMigration(
  actor: Actor,
  rawInput: z.input<typeof legacyMigrationInputSchema>,
) {
  const parsed = legacyMigrationInputSchema.parse(rawInput);
  const { validRows, exceptions } = evaluateLegacyMigrationRows(parsed.rows);
  const fileHash = createHash('sha256').update(JSON.stringify(parsed)).digest('hex');
  const status = exceptions.length > 0 ? 'RECONCILIATION_REQUIRED' : 'DRY_RUN';

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');

    // Cross-match memberNumbers if provided, without ever auto-creating members or touching 15-share allotments
    const memberNums = [...new Set(parsed.rows.map((r) => r.memberNumber).filter((v): v is string => Boolean(v)))];
    const matchedMembers = memberNums.length > 0
      ? await tx.nidhiMemberProfile.findMany({
          where: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, memberNumber: { in: memberNums } },
          select: { memberNumber: true, id: true, membershipStatus: true },
        })
      : [];
    const memberSet = new Set(matchedMembers.filter((m) => m.membershipStatus === 'approved').map((m) => m.memberNumber));
    const missingMemberExceptions = parsed.rows
      .filter((r) => r.memberNumber && !memberSet.has(r.memberNumber))
      .map((r) => ({
        rowRef: r.rowRef,
        legacyAccountRef: r.legacyAccountRef,
        code: 'MEMBER_NOT_FOUND_OR_UNAPPROVED',
        message: `Member ${r.memberNumber} not found as approved member in branch; never auto-created.`,
        quarantined: true,
      }));

    const allExceptions = [...exceptions, ...missingMemberExceptions];
    const finalValid = validRows.filter((r) => !r.memberNumber || memberSet.has(r.memberNumber));
    const quarantinedCount = parsed.rows.length - finalValid.length;

    const batch = await tx.nidhiDepositMigrationBatch.upsert({
      where: {
        tenantId_appType_branchId_batchRef: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: actor.branchId,
          batchRef: parsed.batchRef,
        },
      },
      create: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        batchRef: parsed.batchRef,
        fileHash,
        status: allExceptions.length > 0 ? 'RECONCILIATION_REQUIRED' : status,
        totalRows: parsed.rows.length,
        matchedRows: finalValid.length,
        quarantinedRows: quarantinedCount,
        payloadJson: { validRows: finalValid } as Prisma.InputJsonValue,
        exceptionsJson: allExceptions as Prisma.InputJsonValue,
        makerId: actor.userId,
      },
      update: {
        fileHash,
        status: allExceptions.length > 0 ? 'RECONCILIATION_REQUIRED' : status,
        totalRows: parsed.rows.length,
        matchedRows: finalValid.length,
        quarantinedRows: quarantinedCount,
        payloadJson: { validRows: finalValid } as Prisma.InputJsonValue,
        exceptionsJson: allExceptions as Prisma.InputJsonValue,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_migration_dry_run',
        entityType: 'nidhi_deposit_migration_batch',
        entityId: batch.id,
        newValue: JSON.stringify({
          batchRef: batch.batchRef,
          totalRows: batch.totalRows,
          matchedRows: batch.matchedRows,
          quarantinedRows: batch.quarantinedRows,
        }),
      },
    });

    return batch;
  });
}

export function approveLegacyDepositMigrationBatch(
  actor: Actor,
  input: { batchId: string; allowSkipQuarantined?: boolean },
) {
  const id = nidhiReference.parse(input.batchId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const batch = await tx.nidhiDepositMigrationBatch.findFirstOrThrow({
      where: { id, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
    });
    if (batch.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    if (batch.status === 'APPROVED' || batch.status === 'APPLIED') return batch;
    if (batch.quarantinedRows > 0 && !input.allowSkipQuarantined) {
      throw new Error('NIDHI_MIGRATION_EXCEPTIONS_UNRESOLVED');
    }
    const updated = await tx.nidhiDepositMigrationBatch.update({
      where: { id: batch.id },
      data: {
        status: 'APPROVED',
        checkerId: actor.userId,
        approvedAt: new Date(),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_migration_approved',
        entityType: 'nidhi_deposit_migration_batch',
        entityId: batch.id,
        newValue: JSON.stringify({
          batchRef: batch.batchRef,
          matchedRows: batch.matchedRows,
          quarantinedRows: batch.quarantinedRows,
        }),
      },
    });
    return updated;
  });
}
