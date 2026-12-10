import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import { nidhiMoney } from './approvalIntent';
import { isNidhiSandboxLedgerWriteAllowed, NIDHI_APP_TYPE } from './edition';
import { activePortalMemberScope } from './memberPortalAuth';

const paymentGroup = 'nidhi_member_payments';
const paymentKeyPrefix = 'nidhi_mem_pay:';
export const MEMBER_SANDBOX_PAYMENT_FLAG = 'nidhi_member_sandbox_collection_enabled';
export const MEMBER_PAYMENT_COLLECTION_PREFIX = 'portal-payment-';

export const memberPaymentInput = z.object({
  paymentRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
  targetRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  amount: nidhiMoney,
}).strict();

const paymentRecord = memberPaymentInput.extend({
  version: z.literal(2),
  memberProfileId: z.string(),
  branchId: z.string(),
  targetId: z.string(),
  targetType: z.literal('loan'),
  requestId: z.string(),
  requestHash: z.string(),
}).strict();
type PaymentRecord = z.infer<typeof paymentRecord>;

function decodePayment(value: string) {
  try {
    const result = paymentRecord.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function hash(values: string[]) {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

function verifiedPayment(tenantId: string, payment: PaymentRecord) {
  return payment.requestId === MEMBER_PAYMENT_COLLECTION_PREFIX + hash([tenantId, payment.paymentRef])
    && payment.requestHash === hash([
      tenantId, NIDHI_APP_TYPE, payment.branchId, payment.memberProfileId, payment.paymentRef,
      payment.targetType, payment.targetId, payment.amount,
    ]);
}

export async function memberSandboxPaymentsEnabled(tenantId: string, db: Prisma.TransactionClient = prisma) {
  if (!isNidhiSandboxLedgerWriteAllowed()) return false;
  const setting = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: MEMBER_SANDBOX_PAYMENT_FLAG } },
    select: { value: true },
  });
  return setting?.value === '1';
}

export async function initiateMemberSandboxPayment(
  tenantId: string, memberProfileId: string, input: z.input<typeof memberPaymentInput>,
) {
  const parsed = memberPaymentInput.parse(input);
  const paymentRef = parsed.paymentRef.toLowerCase();
  const amount = new Prisma.Decimal(parsed.amount);
  if (amount.lte(0)) throw new Error('NIDHI_MEMBER_PAYMENT_AMOUNT_INVALID');
  return prisma.$transaction(async (tx) => {
    if (!await memberSandboxPaymentsEnabled(tenantId, tx)) throw new Error('NIDHI_MEMBER_PAYMENT_CHANNEL_DISABLED');
    const member = await tx.nidhiMemberProfile.findFirst({
      where: { ...activePortalMemberScope(tenantId), id: memberProfileId },
      select: { customerId: true, branchId: true },
    });
    if (!member) throw new Error('NIDHI_MEMBER_PAYMENT_TARGET_NOT_FOUND');
    const scope = { tenantId, appType: NIDHI_APP_TYPE, branchId: member.branchId };
    const loans = await tx.loan.findMany({
      where: { ...scope, customerId: member.customerId, deletedAt: null, OR: [{ id: parsed.targetRef }, { loanCode: parsed.targetRef }] },
      select: { id: true, status: true, totalPayable: true, totalCollected: true },
      take: 2,
    });
    if (loans.length !== 1) throw new Error('NIDHI_MEMBER_PAYMENT_TARGET_NOT_FOUND');
    const [loan] = loans;
    const targetId = loan.id;
    const targetType = 'loan';
    const canonicalAmount = amount.toFixed(2);
    const requestId = MEMBER_PAYMENT_COLLECTION_PREFIX + hash([tenantId, paymentRef]);
    const requestHash = hash([tenantId, NIDHI_APP_TYPE, member.branchId, memberProfileId, paymentRef, targetType, targetId, canonicalAmount]);
    const record: PaymentRecord = {
      version: 2, paymentRef, targetRef: parsed.targetRef, memberProfileId, branchId: member.branchId,
      targetId, targetType, amount: canonicalAmount, requestId, requestHash,
    };
    const key = paymentKeyPrefix + paymentRef;
    const where = { tenantId_key: { tenantId, key } };
    let existing = await tx.appSetting.findUnique({ where });
    let replayed = Boolean(existing);
    if (!existing) {
      if (!['active', 'overdue'].includes(loan.status) || amount.gt(loan.totalPayable.minus(loan.totalCollected))) {
        throw new Error('NIDHI_MEMBER_PAYMENT_AMOUNT_INVALID');
      }
      const inserted = await tx.appSetting.createMany({
        data: { tenantId, key, group: paymentGroup, value: JSON.stringify(record) },
        skipDuplicates: true,
      });
      replayed = inserted.count === 0;
      existing = await tx.appSetting.findUniqueOrThrow({ where });
    }
    const saved = existing.group === paymentGroup ? decodePayment(existing.value) : null;
    if (!saved || saved.requestHash !== requestHash || !verifiedPayment(tenantId, saved)) {
      throw new Error('NIDHI_MEMBER_PAYMENT_REPLAY_CONFLICT');
    }
    return { ...await paymentView(tx, scope, saved), replayed };
  }, { isolationLevel: 'ReadCommitted' });
}

async function paymentView(
  db: Prisma.TransactionClient, scope: { tenantId: string; appType: string; branchId: string }, payment: PaymentRecord,
) {
  const receipt = await db.nidhiCollectionReceipt.findFirst({
    where: {
      ...scope, memberProfileId: payment.memberProfileId, requestId: payment.requestId, totalAmount: payment.amount,
      paymentMode: { in: ['verified_upi', 'bank_transfer'] },
      items: { some: { targetId: payment.targetId, targetType: payment.targetType, amount: payment.amount } },
    },
    select: { receiptRef: true, status: true },
  });
  return {
    paymentRef: payment.paymentRef, targetRef: payment.targetRef, amount: payment.amount,
    status: receipt?.status === 'POSTED' ? 'SETTLED_SANDBOX' as const
      : receipt?.status === 'REVERSED' ? 'REVERSED' as const : 'PENDING_SANDBOX_COLLECTION' as const,
    receiptRef: receipt?.receiptRef ?? null,
    requestId: payment.requestId,
  };
}

export async function listMemberPortalPayments(tenantId: string, branchId: string, memberProfileId: string) {
  const rows = await prisma.appSetting.findMany({ where: { tenantId, group: paymentGroup }, orderBy: { updatedAt: 'desc' } });
  const payments = rows.map((row) => decodePayment(row.value)).filter((payment): payment is PaymentRecord =>
    payment !== null && payment.memberProfileId === memberProfileId && payment.branchId === branchId && verifiedPayment(tenantId, payment),
  );
  return Promise.all(payments.map((payment) => paymentView(prisma, { tenantId, branchId, appType: NIDHI_APP_TYPE }, payment)));
}

export async function assertMemberPaymentCollectionInTx(
  db: Prisma.TransactionClient,
  scope: { tenantId: string; appType: string; branchId: string },
  input: {
    memberProfileId: string; requestId: string; upiReference: string;
    children: { targetType: string; targetId: string; amount: string }[];
  },
) {
  const portalRequest = input.requestId.toLowerCase().startsWith(MEMBER_PAYMENT_COLLECTION_PREFIX);
  const paymentRef = input.upiReference.trim().toLowerCase();
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId: scope.tenantId, key: paymentKeyPrefix + paymentRef }, group: paymentGroup },
    select: { value: true },
  });
  const record = row && decodePayment(row.value);
  if (!portalRequest && !record) return;
  if (!await memberSandboxPaymentsEnabled(scope.tenantId, db)) throw new Error('NIDHI_MEMBER_PAYMENT_CHANNEL_DISABLED');
  const [child] = input.children;
  if (!record || !verifiedPayment(scope.tenantId, record) || scope.appType !== NIDHI_APP_TYPE ||
    record.branchId !== scope.branchId || record.memberProfileId !== input.memberProfileId ||
    record.requestId !== input.requestId || record.paymentRef !== paymentRef || input.children.length !== 1 ||
    record.targetId !== child.targetId || record.targetType !== child.targetType ||
    !new Prisma.Decimal(child.amount).eq(record.amount)) {
    throw new Error('NIDHI_MEMBER_PAYMENT_REPLAY_CONFLICT');
  }
}
