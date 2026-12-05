import { createHash } from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/db';
import { lockSandboxLedger, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { assertTallyVoucherLimit, renderTallyVoucherXml, resolveTallyVoucherLimit } from '@/lib/accounting/tallyExport';
import { NIDHI_JOURNAL_SOURCE } from '@/lib/accounting/postingKeys';
import { nidhiReference } from '../approvalIntent';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { DepositDecimal } from '../deposits/terms';

type Actor = NidhiPolicyActor;

export function exportNidhiBankPayoutFile(actor: Actor, payoutBatchId: string) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const existing = await tx.nidhiBankExportBatch.findUnique({
      where: { payoutBatchId },
    });
    if (existing) {
      if (existing.tenantId !== actor.tenantId || existing.appType !== actor.appType || existing.branchId !== actor.branchId) {
        throw new Error('NIDHI_SCOPE_DENIED');
      }
      return existing;
    }

    const batch = await tx.nidhiPayoutBatch.findFirstOrThrow({
      where: { id: payoutBatchId, ...scope },
      include: {
        attempts: {
          include: { obligation: true },
          orderBy: { id: 'asc' },
        },
      },
    });
    if (batch.status !== 'APPROVED') throw new Error('NIDHI_BANK_EXPORT_BATCH_NOT_APPROVED');

    const lines = [
      'WARNING:NOT_FOR_BANK_UPLOAD_SYNTHETIC_SANDBOX_ONLY',
      `HEADER|${batch.batchKey}|${batch.businessDate.toISOString().slice(0, 10)}|${batch.itemCount}|${batch.totalNet.toFixed(2)}`,
      ...batch.attempts.map((a, idx) => {
        const snap = a.obligation.beneficiarySnapshot as { name?: string };
        const safeName = String(snap?.name ?? 'MEMBER').replace(/[|\r\n]/g, ' ');
        return `ROW|${idx + 1}|${a.id}|${safeName}|${a.netAmount.toFixed(2)}|INR`;
      }),
    ];
    const artifactBody = lines.join('\n');
    const fileHash = createHash('sha256').update(artifactBody).digest('hex');

    await tx.nidhiPayoutAttempt.updateMany({
      where: { batchId: batch.id, ...scope, status: 'CREATED' },
      data: { status: 'EXPORTED' },
    });
    await tx.nidhiPayoutBatch.update({
      where: { id: batch.id },
      data: { status: 'EXPORTED' },
    });

    return tx.nidhiBankExportBatch.create({
      data: {
        ...scope,
        payoutBatchId: batch.id,
        adapterVersion: 'SYNTHETIC_SANDBOX_V1',
        fileFormat: 'PIPE_TXT',
        fileHash,
        controlCount: batch.itemCount,
        controlSum: batch.totalNet,
        artifactBody,
        exportedBy: actor.userId,
      },
    });
  });
}

export const splitMappingInputSchema = z.object({
  bankLineId: nidhiReference,
  attemptIds: z.array(nidhiReference).min(1).max(500),
}).strict();

export function recordNidhiBankSplitMapping(actor: Actor, input: z.input<typeof splitMappingInputSchema>) {
  const parsed = splitMappingInputSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const line = await tx.bankStatementLine.findFirstOrThrow({
      where: {
        id: parsed.bankLineId,
        matchedJournalLineId: null,
        status: 'unmatched',
        statement: { bankAccount: { ...scope, isActive: true } },
      },
    });
    const attempts = await tx.nidhiPayoutAttempt.findMany({
      where: { id: { in: parsed.attemptIds }, ...scope, status: { in: ['CREATED', 'EXPORTED'] } },
      include: { batch: true },
    });
    if (attempts.length !== parsed.attemptIds.length) throw new Error('NIDHI_BANK_SPLIT_ATTEMPT_INVALID');
    const sum = attempts.reduce((s, a) => s.plus(a.netAmount), new DepositDecimal(0));
    if (!sum.eq(line.debit)) throw new Error('NIDHI_BANK_SPLIT_MISMATCH');

    const created = [];
    for (const att of attempts) {
      created.push(await tx.nidhiBankSplitMapping.create({
        data: {
          ...scope,
          bankLineId: line.id,
          payoutAttemptId: att.id,
          amount: att.netAmount,
          makerId: att.batch.makerId,
          checkerId: actor.userId,
        },
      }));
    }
    return created;
  });
}

export const tallyManifestInputSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  ledgerVersion: nidhiReference.default('nidhi-v3-sandbox'),
}).strict();

export function exportNidhiTallyManifest(actor: Actor, input: z.input<typeof tallyManifestInputSchema>) {
  const parsed = tallyManifestInputSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const fromDate = sandboxLedgerBusinessDay(parsed.from);
  const toDate = sandboxLedgerBusinessDay(parsed.to);
  if (toDate < fromDate) throw new Error('NIDHI_TALLY_DATE_RANGE');

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const [settings, limit] = await Promise.all([
      tx.accountingSettings.findUnique({ where: { tenantId: scope.tenantId }, select: { tallyCompanyName: true } }),
      tx.appSetting.findUnique({ where: { tenantId_key: { tenantId: scope.tenantId, key: 'tally_export_max_vouchers' } } }),
    ]);
    const maxVouchers = resolveTallyVoucherLimit(limit?.value);
    const events = await tx.nidhiFinancialEvent.findMany({
      where: {
        ...scope,
        businessDate: { gte: fromDate, lte: toDate },
        journal: { ...scope, sourceType: NIDHI_JOURNAL_SOURCE, status: 'posted' },
      },
      include: {
        journal: {
          include: {
            lines: { include: { account: { select: { name: true } } }, orderBy: { lineNo: 'asc' } },
          },
        },
      },
      orderBy: [{ businessDate: 'asc' }, { id: 'asc' }],
      take: maxVouchers + 1,
    });
    assertTallyVoucherLimit(events.length, maxVouchers);
    const entries = events.map(({ journal }) => journal);
    const xml = renderTallyVoucherXml(entries, settings?.tallyCompanyName?.trim() || '##SVCurrentCompany');

    const totalDebit = entries.reduce((s, j) => s.plus(j.totalDebit), new DepositDecimal(0)).toFixed(2);
    const totalCredit = entries.reduce((s, j) => s.plus(j.totalCredit), new DepositDecimal(0)).toFixed(2);
    const fileHash = createHash('sha256').update(xml).digest('hex');

    const existing = await tx.nidhiTallyExportManifest.findUnique({
      where: {
        tenantId_appType_branchId_periodFrom_periodTo_fileHash: {
          ...scope,
          periodFrom: fromDate,
          periodTo: toDate,
          fileHash,
        },
      },
    });
    if (existing) {
      if (existing.ledgerVersion !== parsed.ledgerVersion) throw new Error('NIDHI_TALLY_LEDGER_VERSION_CONFLICT');
      return existing;
    }

    return tx.nidhiTallyExportManifest.create({
      data: {
        ...scope,
        periodFrom: fromDate,
        periodTo: toDate,
        ledgerVersion: parsed.ledgerVersion,
        voucherCount: entries.length,
        totalDebit,
        totalCredit,
        fileHash,
        voucherIdsJson: entries.map((e) => e.id),
        sourceEventIdsJson: events.map((e) => e.id),
        xmlPayload: xml,
        exportedBy: actor.userId,
      },
    });
  });
}

export async function listNidhiBankAndTallySummaries(actor: Actor) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const [exports, manifests] = await Promise.all([
      tx.nidhiBankExportBatch.findMany({ where: scope, orderBy: { exportedAt: 'desc' }, take: 25 }),
      tx.nidhiTallyExportManifest.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 25 }),
    ]);
    return {
      bankExports: exports.map((e) => ({
        id: e.id,
        kind: 'BANK_EXPORT' as const,
        reference: e.payoutBatchId,
        format: `${e.adapterVersion} (${e.fileFormat})`,
        count: e.controlCount,
        amount: e.controlSum.toFixed(2),
        fileHash: e.fileHash.slice(0, 12),
        date: e.exportedAt.toISOString().slice(0, 10),
      })),
      tallyManifests: manifests.map((m) => ({
        id: m.id,
        kind: 'TALLY_MANIFEST' as const,
        reference: `${m.periodFrom.toISOString().slice(0, 10)}..${m.periodTo.toISOString().slice(0, 10)}`,
        format: m.ledgerVersion,
        count: m.voucherCount,
        amount: m.totalDebit.toFixed(2),
        fileHash: m.fileHash.slice(0, 12),
        date: m.createdAt.toISOString().slice(0, 10),
      })),
    };
  });
}
