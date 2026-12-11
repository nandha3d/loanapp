import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import {
  confirmNidhiDigitalCollectionInTx,
  postNidhiUnifiedBranchCashCollectionInTx,
  quoteNidhiCollectionFromServer,
  reverseNidhiCollectionReceiptInTx,
} from '@/lib/nidhi/collections';
import { getNidhiEdition, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const collectionChildSchema = z
  .object({
    targetType: z.enum(['loan', 'rd_installment']),
    targetId: nidhiReference,
    requestKey: nidhiReference,
    amount: nidhiMoney,
    principalAmt: nidhiMoney.optional(),
    interestAmt: nidhiMoney.optional(),
    decisionId: nidhiReference,
  })
  .strict();

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('quoteCollection'),
    customerId: nidhiReference,
    requestId: nidhiReference,
    collectionDate: z.iso.date(),
    paymentMode: z.enum(['cash', 'verified_upi', 'cheque', 'bank_transfer']),
    upiReference: z.string().trim().max(128).optional(),
    allocations: z.array(
      z.object({
        targetType: z.enum(['loan', 'rd_installment', 'fd_installment', 'fee']),
        targetId: nidhiReference,
        amount: nidhiMoney,
      }).strict(),
    ).min(1),
  }).strict(),
  z.object({
    command: z.literal('postCashCollection'),
    memberProfileId: nidhiReference,
    requestId: nidhiReference,
    collectionDate: z.iso.date(),
    children: z.array(collectionChildSchema).min(1),
  }).strict(),
  z.object({
    command: z.literal('confirmDigitalCollection'),
    memberProfileId: nidhiReference,
    requestId: nidhiReference,
    collectionDate: z.iso.date(),
    paymentMode: z.enum(['verified_upi', 'bank_transfer']),
    upiReference: z.string().trim().min(1).max(128),
    settlementLineId: nidhiReference,
    children: z.array(collectionChildSchema).min(1),
  }).strict(),
  z.object({
    command: z.literal('reverseCollection'),
    receiptId: nidhiReference,
    sourceRef: nidhiReference,
    businessDate: z.iso.date(),
    reason: z.string().trim().min(2).max(255),
    decisionId: nidhiReference.optional(),
    reversalDecisions: z.record(nidhiReference, nidhiReference).optional(),
    settlementLineId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('getReceipt'),
    receiptId: nidhiReference,
  }).strict(),
]);

const READ_OR_QUOTE_COMMANDS = new Set(['quoteCollection', 'getReceipt']);

export async function POST(request: Request) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') return fail('NIDHI_ROUTE_DISABLED', 404);
  if (request.headers.get('origin') !== edition.origin || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }
  const branch = nidhiReference.safeParse(request.headers.get('x-branch-id'));
  if (!branch.success) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  const actor = await getNidhiWebPolicyActor(branch.data);
  if (!actor) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);

  const role = await resolveNidhiAuthorityRole({
    tenantId: actor.tenantId,
    branchId: actor.branchId,
    userId: actor.userId,
  });
  if (!role) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('NIDHI_COLLECTION_COMMAND_INVALID', 400);

  const input = parsed.data;
  if (!READ_OR_QUOTE_COMMANDS.has(input.command) && role !== 'checker') {
    return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  }

  try {
    if (input.command === 'quoteCollection') {
      const quote = await quoteNidhiCollectionFromServer(actor, input);
      return ok(quote);
    }
    if (input.command === 'getReceipt') {
      const receipt = await prisma.nidhiCollectionReceipt.findFirst({
        where: {
          id: input.receiptId,
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: actor.branchId,
        },
        include: { items: true },
      });
      if (!receipt) return fail('NIDHI_COLLECTION_RECEIPT_NOT_FOUND', 404);
      const [member, customer] = await Promise.all([
        prisma.nidhiMemberProfile.findFirst({
          where: { id: receipt.memberProfileId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
          select: { memberNumber: true },
        }),
        prisma.customer.findFirst({
          where: { id: receipt.customerId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
          select: { name: true, customerCode: true },
        }),
      ]);
      return ok({
        id: receipt.id,
        receiptRef: receipt.receiptRef,
        requestId: receipt.requestId,
        status: receipt.status,
        paymentMode: receipt.paymentMode,
        upiReference: null,
        collectionDate: receipt.collectionDate.toISOString().slice(0, 10),
        totalAmount: receipt.totalAmount.toFixed(2),
        memberNumber: member?.memberNumber ?? '-',
        customerName: customer?.name ?? '-',
        customerCode: customer?.customerCode ?? '-',
        items: receipt.items.map((item) => ({
          id: item.id,
          targetType: item.targetType,
          targetId: item.targetId,
          amount: item.amount.toFixed(2),
          principalAmt: item.principalAmt.toFixed(2),
          interestAmt: item.interestAmt.toFixed(2),
          penaltyAmt: item.penaltyAmt.toFixed(2),
          eventId: item.eventId,
        })),
      });
    }
    if (input.command === 'postCashCollection') {
      const { matrix } = buildSandboxLedgerMatrixSummary();
      const result = await prisma.$transaction(
        (tx) =>
          postNidhiUnifiedBranchCashCollectionInTx(tx, actor, matrix, {
            memberProfileId: input.memberProfileId,
            requestId: input.requestId,
            collectionDate: input.collectionDate,
            children: input.children,
          }),
        { isolationLevel: 'RepeatableRead' },
      );
      return ok(result);
    }
    if (input.command === 'confirmDigitalCollection') {
      const { matrix } = buildSandboxLedgerMatrixSummary();
      const result = await prisma.$transaction(
        (tx) =>
          confirmNidhiDigitalCollectionInTx(tx, actor, matrix, {
            memberProfileId: input.memberProfileId,
            requestId: input.requestId,
            collectionDate: input.collectionDate,
            paymentMode: input.paymentMode,
            upiReference: input.upiReference,
            settlementLineId: input.settlementLineId,
            children: input.children,
          }),
        { isolationLevel: 'RepeatableRead' },
      );
      return ok(result);
    }
    const result = await prisma.$transaction(
      (tx) =>
        reverseNidhiCollectionReceiptInTx(tx, actor, {
          receiptId: input.receiptId,
          sourceRef: input.sourceRef,
          businessDate: input.businessDate,
          reason: input.reason,
          decisionId: input.decisionId,
          reversalDecisions: input.reversalDecisions,
          settlementLineId: input.settlementLineId,
        }),
      { isolationLevel: 'RepeatableRead' },
    );
    return ok(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NIDHI_COLLECTION_COMMAND_FAILED';
    return fail(message, message.startsWith('NIDHI_') ? 400 : 500);
  }
}
