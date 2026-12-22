import { createHash } from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/db';
import { lockSandboxLedger, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import {
  assertTallyVoucherLimit,
  NIDHI_TALLY_JOURNAL_SOURCES,
  renderTallyVoucherXml,
  resolveTallyVoucherLimit,
} from '@/lib/accounting/tallyExport';
import { nidhiReference } from '../approvalIntent';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { DepositDecimal } from '../deposits/terms';
import { readDividendPayoutSnapshot } from '../membership/dividendPayouts';

type Actor = NidhiPolicyActor;

export function exportNidhiBankPayoutFile(actor: Actor, payoutBatchId: string, payoutType?: 'DIVIDEND') {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const batch = await tx.nidhiPayoutBatch.findFirstOrThrow({
      where: { id: payoutBatchId, ...scope, payoutType },
      include: { attempts: { include: { obligation: true }, orderBy: { id: 'asc' } } },
    });
    const existing = await tx.nidhiBankExportBatch.findUnique({
      where: { payoutBatchId },
    });
    if (existing) {
      if (existing.tenantId !== actor.tenantId || existing.appType !== actor.appType || existing.branchId !== actor.branchId) {
        throw new Error('NIDHI_SCOPE_DENIED');
      }
      return existing;
    }

    if (batch.status !== 'APPROVED') throw new Error('NIDHI_BANK_EXPORT_BATCH_NOT_APPROVED');

    const lines = [
      'WARNING:NOT_FOR_BANK_UPLOAD_SYNTHETIC_SANDBOX_ONLY',
      `HEADER|${batch.batchKey}|${batch.businessDate.toISOString().slice(0, 10)}|${batch.itemCount}|${batch.totalNet.toFixed(2)}`,
      ...batch.attempts.map((a, idx) => {
        const snap = a.obligation.beneficiarySnapshot as { name?: string };
        const name = a.obligation.sourceType === 'DIVIDEND'
          ? readDividendPayoutSnapshot(a.obligation.beneficiarySnapshot).beneficiary.name
          : snap?.name;
        const safeName = String(name ?? 'MEMBER').replace(/[|\r\n]/g, ' ');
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
    const entries = await tx.journalEntry.findMany({
      where: {
        ...scope,
        status: 'posted',
        sourceType: { in: [...NIDHI_TALLY_JOURNAL_SOURCES] },
        entryDate: { gte: fromDate, lte: toDate },
      },
      include: {
        lines: { include: { account: { select: { name: true } } }, orderBy: { lineNo: 'asc' } },
      },
      orderBy: [{ entryDate: 'asc' }, { id: 'asc' }],
      take: maxVouchers + 1,
    });
    assertTallyVoucherLimit(entries.length, maxVouchers);
    const linkedEvents = entries.length > 0
      ? await tx.nidhiFinancialEvent.findMany({
          where: { ...scope, journalEntryId: { in: entries.map((e) => e.id) } },
          select: { id: true },
          orderBy: { id: 'asc' },
        })
      : [];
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
        sourceEventIdsJson: linkedEvents.map((e) => e.id),
        xmlPayload: xml,
        exportedBy: actor.userId,
      },
    });
  });
}

export async function updateNidhiTallyCompanyName(actor: Actor, tallyCompanyName: string) {
  const clean = z.string().trim().max(160).parse(tallyCompanyName);
  const nextValue = clean.length > 0 ? clean : null;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const updated = await tx.accountingSettings.upsert({
      where: { tenantId: actor.tenantId },
      create: { tenantId: actor.tenantId, tallyCompanyName: nextValue, postingOverrides: '{}' },
      update: { tallyCompanyName: nextValue },
      select: { tenantId: true, tallyCompanyName: true },
    });
    await tx.accountingAuditLog.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        userId: actor.userId,
        action: 'tally_settings_updated',
        entityType: 'accounting_settings',
        entityId: actor.tenantId,
        after: JSON.stringify({ tallyCompanyName: updated.tallyCompanyName }),
      },
    });
    return updated;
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
