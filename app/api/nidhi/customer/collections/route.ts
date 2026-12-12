import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  confirmNidhiDigitalCollectionInTx,
  postNidhiUnifiedBranchCashCollectionInTx,
  quoteNidhiCollectionFromServer,
  reverseNidhiCollectionReceiptInTx,
} from '@/lib/nidhi/collections';
import { getNidhiCustomerCollectionsData } from '@/lib/nidhi/customerCollectionsTeller';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import {
  logReceiptReprint,
  recordOfflineCollectionException,
  resolveOfflineCollectionException,
} from '@/lib/nidhi/tellerCustodyOps';
import { approvedRequestKey, markWorkflowExecuted, resolveDecisionIdForOperation } from '@/lib/nidhi/workflowOrchestrator';

const collectionChildSchema = z
  .object({
    targetType: z.enum(['loan', 'rd_installment']),
    targetId: nidhiReference,
    requestKey: nidhiReference.optional(),
    amount: nidhiMoney,
    principalAmt: nidhiMoney.optional(),
    interestAmt: nidhiMoney.optional(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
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
    workflowRequestId: nidhiReference.optional(),
    reversalDecisions: z.record(nidhiReference, nidhiReference).optional(),
    settlementLineId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('getReceipt'),
    receiptId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('reprintReceipt'),
    receiptId: nidhiReference,
    reason: z.string().trim().min(3).max(255),
  }).strict(),
  z.object({
    command: z.literal('recordOfflineException'),
    exceptionId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
    channelRef: z.string().trim().min(2).max(120),
    amount: nidhiMoney,
    memberProfileId: nidhiReference.optional(),
    reason: z.string().trim().min(3).max(255),
  }).strict(),
  z.object({
    command: z.literal('resolveOfflineException'),
    exceptionId: z.string().trim().min(2).max(128),
    status: z.enum(['RESOLVED', 'REJECTED']),
    resolutionNote: z.string().trim().min(3).max(255),
  }).strict(),
]);

const READ_OR_QUOTE_COMMANDS = new Set(['quoteCollection', 'getReceipt']);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  return withNoStore(ok(await getNidhiCustomerCollectionsData(result.staff)));
}

export async function POST(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (
    request.headers.get('origin') !== profile.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return withNoStore(fail('NIDHI_POLICY_ORIGIN_DENIED', 403));
  }

  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_COLLECTION_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const role = result.workspace.financialAuthority.reviewer;
  if (!role) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  const input = parsed.data;
  if (!READ_OR_QUOTE_COMMANDS.has(input.command) && role !== 'checker') {
    return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  }

  try {
    const actor = result.staff;
    if (input.command === 'quoteCollection') {
      return withNoStore(ok(await quoteNidhiCollectionFromServer(actor, input)));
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
      if (!receipt) return withNoStore(fail('NIDHI_COLLECTION_RECEIPT_NOT_FOUND', 404));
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
      return withNoStore(ok({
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
      }));
    }
    if (input.command === 'postCashCollection' || input.command === 'confirmDigitalCollection') {
      const { matrix } = buildSandboxLedgerMatrixSummary();
      const resolvedChildren = await Promise.all(
        input.children.map(async (child) => {
          const decisionId = await resolveDecisionIdForOperation(actor, {
            decisionId: child.decisionId,
            workflowRequestId: child.workflowRequestId,
            operationKind: child.targetType === 'loan' ? 'collectionLoanRepayment' : 'postRdReceipt',
            subjectRef: child.targetId,
            expectedTarget: {
              requestKey: child.requestKey,
              [child.targetType === 'loan' ? 'collectionDate' : 'valueDate']: input.collectionDate,
            },
          });
          const requestKey = await approvedRequestKey(actor, decisionId, child.requestKey);
          return { ...child, requestKey, decisionId };
        }),
      );
      const posted = await prisma.$transaction(
        (tx) =>
          input.command === 'postCashCollection'
            ? postNidhiUnifiedBranchCashCollectionInTx(tx, actor, matrix, {
                memberProfileId: input.memberProfileId,
                requestId: input.requestId,
                collectionDate: input.collectionDate,
                children: resolvedChildren,
              })
            : confirmNidhiDigitalCollectionInTx(tx, actor, matrix, {
                memberProfileId: input.memberProfileId,
                requestId: input.requestId,
                collectionDate: input.collectionDate,
                paymentMode: input.paymentMode,
                upiReference: input.upiReference,
                settlementLineId: input.settlementLineId,
                children: resolvedChildren,
              }),
        { isolationLevel: 'RepeatableRead' },
      );
      await Promise.all(
        resolvedChildren.map((c) =>
          markWorkflowExecuted(actor, {
            requestId: c.workflowRequestId,
            policyDecisionId: c.decisionId,
            operationKind: c.targetType === 'loan' ? 'collectionLoanRepayment' : 'postRdReceipt',
            subjectRef: c.targetId,
          }),
        ),
      );
      return withNoStore(ok(posted));
    }
    if (input.command === 'reprintReceipt') {
      return withNoStore(ok(await logReceiptReprint(actor, input.receiptId, input.reason)));
    }
    if (input.command === 'recordOfflineException') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await recordOfflineCollectionException(actor, rest)));
    }
    if (input.command === 'resolveOfflineException') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await resolveOfflineCollectionException(actor, rest)));
    }
    const receipt = await prisma.nidhiCollectionReceipt.findFirst({
      where: { id: input.receiptId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId },
      include: { items: true },
    });
    const resolvedReversalDecisions = { ...(input.reversalDecisions ?? {}) };
    if (receipt && Object.keys(resolvedReversalDecisions).length === 0) {
      for (const item of receipt.items) {
        if (!item.eventId) continue;
        resolvedReversalDecisions[item.eventId] = await resolveDecisionIdForOperation(actor, {
          decisionId: input.decisionId,
          workflowRequestId: input.workflowRequestId,
          operationKind: 'reverseEvent',
          expectedTarget: { originalEventId: item.eventId },
        });
      }
    }
    const primaryDecisionId = input.decisionId ?? Object.values(resolvedReversalDecisions)[0];
    const reversed = await prisma.$transaction(
      (tx) =>
        reverseNidhiCollectionReceiptInTx(tx, actor, {
          receiptId: input.receiptId,
          sourceRef: input.sourceRef,
          businessDate: input.businessDate,
          reason: input.reason,
          decisionId: primaryDecisionId,
          reversalDecisions: Object.keys(resolvedReversalDecisions).length > 0 ? resolvedReversalDecisions : undefined,
          settlementLineId: input.settlementLineId,
        }),
      { isolationLevel: 'RepeatableRead' },
    );
    await markWorkflowExecuted(actor, {
      requestId: input.workflowRequestId,
      policyDecisionId: primaryDecisionId,
      operationKind: 'reverseEvent',
    });
    return withNoStore(ok(reversed));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_COLLECTION_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
