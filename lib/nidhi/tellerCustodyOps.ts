import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from './approvalIntent';
import { requireNidhiBranchAuthority } from './branchAuthority';
import { cashTransferSchema } from './paymentsTellerBankRules';
import type { NidhiPolicyActor } from './policyStore';

type Actor = NidhiPolicyActor;
const TRANSFER_GROUP = 'nidhi_cash_transfers';
const EXCEPTION_GROUP = 'nidhi_offline_exceptions';
const REPRINT_GROUP = 'nidhi_receipt_reprints';

export interface VaultDrawerTransferRecord {
  appType: string;
  branchId: string;
  transferRef: string;
  direction: 'VAULT_TO_DRAWER' | 'DRAWER_TO_VAULT';
  fromHolderId: string;
  toHolderId: string;
  amount: string;
  businessDate: string;
  notes: string;
  status: 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'REJECTED' | 'RETURNED_ACKNOWLEDGED';
  rejectionReason?: string;
  requestedById?: string;
  createdAt: string;
  actedAt?: string;
  actedById?: string;
}

export interface OfflineExceptionRecord {
  appType: string;
  branchId: string;
  exceptionId: string;
  channelRef: string;
  amount: string;
  memberProfileId?: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED' | 'REJECTED';
  createdById: string;
  createdAt: string;
  resolvedById?: string;
  resolutionNote?: string;
  resolvedAt?: string;
}

export async function proposeVaultDrawerTransfer(
  actor: Actor,
  input: z.input<typeof cashTransferSchema>,
): Promise<VaultDrawerTransferRecord> {
  const parsed = cashTransferSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_cash_xfer:${parsed.transferRef}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) throw new Error('NIDHI_CASH_TRANSFER_DUPLICATE_REF');

    const record: VaultDrawerTransferRecord = {
      ...parsed,
      appType: actor.appType,
      branchId: actor.branchId,
      requestedById: actor.userId,
      status: 'PENDING_ACCEPTANCE',
      createdAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key,
        value: JSON.stringify(record),
        group: TRANSFER_GROUP,
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_CASH_TRANSFER_INITIATED',
        entityType: 'teller_cash_transfer',
        entityId: parsed.transferRef,
        newValue: JSON.stringify(record),
      },
    });
    return record;
  });
}

export async function actOnVaultDrawerTransfer(
  actor: Actor,
  input: {
    transferRef: string;
    decision: 'ACCEPT' | 'REJECT' | 'ACKNOWLEDGE_RETURN';
    reason?: string;
  },
): Promise<VaultDrawerTransferRecord> {
  const cleanRef = z.string().trim().min(2).max(128).parse(input.transferRef);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, input.decision === 'ACKNOWLEDGE_RETURN' ? 'make' : 'check');
    const key = `nidhi_cash_xfer:${cleanRef}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_CASH_TRANSFER_NOT_FOUND');
    const record = JSON.parse(row.value) as VaultDrawerTransferRecord;
    if (record.appType !== actor.appType || record.branchId !== actor.branchId) {
      throw new Error('NIDHI_CASH_TRANSFER_NOT_FOUND');
    }

    if (input.decision === 'ACCEPT' || input.decision === 'REJECT') {
      if (record.status !== 'PENDING_ACCEPTANCE') {
        throw new Error('NIDHI_CASH_TRANSFER_STATE_INVALID');
      }
      if (record.fromHolderId === actor.userId) {
        throw new Error('NIDHI_CASH_TRANSFER_SELF_DENIED');
      }
      if (input.decision === 'REJECT' && (!input.reason || input.reason.trim().length < 3)) {
        throw new Error('NIDHI_REJECTION_REASON_REQUIRED');
      }
    } else {
      if (record.status !== 'REJECTED') {
        throw new Error('NIDHI_CASH_TRANSFER_STATE_INVALID');
      }
      if (record.toHolderId === actor.userId && record.fromHolderId !== actor.userId) {
        throw new Error('NIDHI_CASH_TRANSFER_RETURN_SENDER_ONLY');
      }
    }

    if (input.decision === 'ACCEPT') {
      const amount = new Prisma.Decimal(nidhiMoney.parse(record.amount));
      await requireNidhiBranchAuthority(tx, actor, {
        action: 'vault_drawer_transfer', subject: cleanRef, intent: JSON.stringify(record),
        requesterId: record.requestedById ?? actor.userId, amount, cash: amount,
      });
    }
    const updated: VaultDrawerTransferRecord = {
      ...record,
      status:
        input.decision === 'ACCEPT'
          ? 'ACCEPTED'
          : input.decision === 'REJECT'
            ? 'REJECTED'
            : 'RETURNED_ACKNOWLEDGED',
      rejectionReason: input.reason ?? record.rejectionReason,
      actedAt: new Date().toISOString(),
      actedById: actor.userId,
    };
    await tx.appSetting.update({
      where: { id: row.id },
      data: { value: JSON.stringify(updated) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: `NIDHI_CASH_TRANSFER_${updated.status}`,
        entityType: 'teller_cash_transfer',
        entityId: cleanRef,
        newValue: JSON.stringify(updated),
      },
    });
    return updated;
  });
}

export async function assertNoUnresolvedCashTransfersInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  businessDate: string,
) {
  const rows = await tx.appSetting.findMany({
    where: { tenantId, group: TRANSFER_GROUP },
  });
  const unresolved = rows
    .map((r) => JSON.parse(r.value) as VaultDrawerTransferRecord)
    .filter(
      (t) =>
        t.businessDate === businessDate &&
        (t.status === 'PENDING_ACCEPTANCE' || t.status === 'REJECTED'),
    );
  if (unresolved.length > 0) {
    throw new Error('NIDHI_UNRESOLVED_CASH_TRANSFERS_REMAIN');
  }
}

export async function logReceiptReprint(actor: Actor, receiptId: string, reason: string) {
  const cleanId = nidhiReference.parse(receiptId);
  const cleanReason = z.string().trim().min(3).max(255).parse(reason);
  return runNidhiLedgerTransaction(async (tx) => {
    const receipt = await tx.nidhiCollectionReceipt.findFirst({
      where: {
        id: cleanId,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
      },
      include: { items: true },
    });
    if (!receipt) throw new Error('NIDHI_RECEIPT_NOT_FOUND');

    const key = `nidhi_reprint:${receipt.id}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    const prevCount = existing ? (JSON.parse(existing.value) as { count: number }).count : 0;
    const nextCount = prevCount + 1;

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: {
        tenantId: actor.tenantId,
        key,
        value: JSON.stringify({ count: nextCount, lastReason: cleanReason, lastAt: new Date().toISOString() }),
        group: REPRINT_GROUP,
      },
      update: {
        value: JSON.stringify({ count: nextCount, lastReason: cleanReason, lastAt: new Date().toISOString() }),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_RECEIPT_REPRINTED',
        entityType: 'collection_receipt',
        entityId: receipt.id,
        newValue: JSON.stringify({
          receiptRef: receipt.receiptRef,
          reprintCount: nextCount,
          reason: cleanReason,
        }),
      },
    });

    return {
      receiptId: receipt.id,
      receiptRef: receipt.receiptRef,
      status: receipt.status,
      reprintCount: nextCount,
      allocations: receipt.items.map((i) => ({
        targetType: i.targetType,
        targetId: i.targetId,
        amount: i.amount.toFixed(2),
      })),
    };
  });
}

const offlineExceptionSchema = z.object({
  exceptionId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  channelRef: z.string().trim().min(2).max(120),
  amount: nidhiMoney,
  memberProfileId: nidhiReference.optional(),
  reason: z.string().trim().min(3).max(255),
}).strict();

export async function recordOfflineCollectionException(
  actor: Actor,
  input: z.input<typeof offlineExceptionSchema>,
): Promise<OfflineExceptionRecord> {
  const parsed = offlineExceptionSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_off_exc:${parsed.exceptionId}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) throw new Error('NIDHI_OFFLINE_EXCEPTION_DUPLICATE');
    if (parsed.memberProfileId) {
      const member = await tx.nidhiMemberProfile.findFirst({
        where: { id: parsed.memberProfileId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
        select: { id: true },
      });
      if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');
    }

    const record: OfflineExceptionRecord = {
      ...parsed,
      appType: actor.appType,
      branchId: actor.branchId,
      status: 'OPEN',
      createdById: actor.userId,
      createdAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key,
        value: JSON.stringify(record),
        group: EXCEPTION_GROUP,
      },
    });
    return record;
  });
}

export async function resolveOfflineCollectionException(
  actor: Actor,
  input: { exceptionId: string; status: 'RESOLVED' | 'REJECTED'; resolutionNote: string },
): Promise<OfflineExceptionRecord> {
  const cleanId = z.string().trim().min(2).max(128).parse(input.exceptionId);
  const cleanNote = z.string().trim().min(3).max(255).parse(input.resolutionNote);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_off_exc:${cleanId}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_OFFLINE_EXCEPTION_NOT_FOUND');
    const record = JSON.parse(row.value) as OfflineExceptionRecord;
    if (record.appType !== actor.appType || record.branchId !== actor.branchId) {
      throw new Error('NIDHI_OFFLINE_EXCEPTION_NOT_FOUND');
    }
    if (record.createdById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }
    if (record.status !== 'OPEN') {
      if (record.status === input.status && record.resolutionNote === cleanNote) return record;
      throw new Error('NIDHI_OFFLINE_EXCEPTION_ALREADY_DECIDED');
    }

    const updated: OfflineExceptionRecord = {
      ...record,
      status: input.status,
      resolvedById: actor.userId,
      resolutionNote: cleanNote,
      resolvedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({
      where: { id: row.id },
      data: { value: JSON.stringify(updated) },
    });
    return updated;
  });
}

export async function listTellerCustodyOps({ tenantId, appType, branchId }: Pick<Actor, 'tenantId' | 'appType' | 'branchId'>) {
  const [transfers, exceptions] = await Promise.all([
    prisma.appSetting.findMany({
      where: { tenantId, group: TRANSFER_GROUP },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.appSetting.findMany({
      where: { tenantId, group: EXCEPTION_GROUP },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);
  return {
    cashTransfers: transfers.map((t) => JSON.parse(t.value) as VaultDrawerTransferRecord)
      .filter((record) => record.appType === appType && record.branchId === branchId),
    offlineExceptions: exceptions.map((e) => JSON.parse(e.value) as OfflineExceptionRecord)
      .filter((record) => record.appType === appType && record.branchId === branchId),
  };
}
