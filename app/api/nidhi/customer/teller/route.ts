import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerTellerData } from '@/lib/nidhi/customerCollectionsTeller';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { markWorkflowExecuted, resolveDecisionIdForOperation } from '@/lib/nidhi/workflowOrchestrator';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import {
  approveNidhiCashVarianceAndCloseInTx,
  executeNidhiBusinessDayCloseInTx,
  openNidhiTellerSessionInTx,
  presentNidhiChequeInstrumentInTx,
  previewNidhiDayCloseFromServer,
  receiveNidhiChequeInstrumentInTx,
  reopenNidhiBusinessDayInTx,
  settleNidhiChequeInstrumentInTx,
} from '@/lib/nidhi/teller';
import { actOnVaultDrawerTransfer, proposeVaultDrawerTransfer } from '@/lib/nidhi/tellerCustodyOps';
import { cashTransferSchema } from '@/lib/nidhi/paymentsTellerBankRules';

const countSchema = z.object({
  denomination: z.number().int().positive(),
  pieceCount: z.number().int().nonnegative(),
}).strict();

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('openSession'),
    businessDate: z.iso.date(),
    openingBalance: nidhiMoney.optional(),
  }).strict(),
  z.object({
    command: z.literal('previewDayClose'),
    businessDate: z.iso.date(),
    counts: z.array(countSchema).min(1),
  }).strict(),
  z.object({
    command: z.literal('executeDayClose'),
    businessDate: z.iso.date(),
    closeDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    counts: z.array(countSchema).min(1),
    remarks: z.string().trim().max(255).optional(),
  }).strict(),
  z.object({
    command: z.literal('approveCashVarianceClose'),
    businessDate: z.iso.date(),
    closeDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    counts: z.array(countSchema).min(1),
    remarks: z.string().trim().min(1).max(255),
  }).strict(),
  z.object({
    command: z.literal('reopenBusinessDay'),
    businessDate: z.iso.date(),
    reopenDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    reason: z.string().trim().min(1).max(255),
  }).strict(),
  z.object({
    command: z.literal('receiveCheque'),
    chequeNumber: z.string().trim().min(2).max(40),
    bankName: z.string().trim().min(2).max(100),
    chequeDate: z.iso.date(),
    memberProfileId: nidhiReference,
    loanId: nidhiReference,
    principalAmt: nidhiMoney,
    interestAmt: nidhiMoney.optional(),
  }).strict(),
  z.object({
    command: z.literal('presentCheque'),
    chequeId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('settleCheque'),
    chequeId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().positive(),
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    outcome: z.enum(['CLEARED', 'RETURNED']),
    settlementLineId: nidhiReference.optional(),
    returnReason: z.string().trim().min(2).max(255).optional(),
  }).strict(),
  cashTransferSchema.extend({ command: z.literal('proposeCashTransfer') }).strict(),
  z.object({
    command: z.literal('actCashTransfer'),
    transferRef: z.string().trim().min(2).max(128),
    decision: z.enum(['ACCEPT', 'REJECT', 'ACKNOWLEDGE_RETURN']),
    reason: z.string().trim().max(255).optional(),
  }).strict(),
]);

const CHECKER_ONLY_COMMANDS = new Set([
  'executeDayClose',
  'approveCashVarianceClose',
  'reopenBusinessDay',
  'settleCheque',
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  return withNoStore(ok(await getNidhiCustomerTellerData(result.staff, result.workspace.businessDate)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_TELLER_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const role = result.workspace.financialAuthority.reviewer;
  if (!role) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  const input = parsed.data;
  if (CHECKER_ONLY_COMMANDS.has(input.command) && role !== 'checker') {
    return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  }

  try {
    const actor = result.staff;
    if (input.command === 'openSession') {
      const session = await prisma.$transaction(
        (tx) => openNidhiTellerSessionInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ sessionId: session.id, status: session.status, openingBalance: session.openingBalance.toFixed(2) }));
    }
    if (input.command === 'previewDayClose') {
      return withNoStore(ok(await previewNidhiDayCloseFromServer(actor, input)));
    }
    if (input.command === 'approveCashVarianceClose') {
      const closeDecisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.closeDecisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'dayClose',
        expectedTarget: { businessDate: input.businessDate },
      });
      const closed = await prisma.$transaction(
        (tx) => approveNidhiCashVarianceAndCloseInTx(tx, actor, { ...input, closeDecisionId }),
        { isolationLevel: 'RepeatableRead' },
      );
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: closeDecisionId,
        operationKind: 'dayClose',
        subjectRef: input.businessDate,
      });
      return withNoStore(ok(closed));
    }
    if (input.command === 'proposeCashTransfer') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await proposeVaultDrawerTransfer(actor, rest)));
    }
    if (input.command === 'actCashTransfer') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await actOnVaultDrawerTransfer(actor, rest)));
    }
    if (input.command === 'reopenBusinessDay') {
      const reopenDecisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.reopenDecisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'dayReopen',
        expectedTarget: { businessDate: input.businessDate, reason: input.reason },
      });
      const reopened = await prisma.$transaction(
        (tx) => reopenNidhiBusinessDayInTx(tx, actor, { ...input, reopenDecisionId }),
        { isolationLevel: 'RepeatableRead' },
      );
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: reopenDecisionId,
        operationKind: 'dayReopen',
        subjectRef: input.businessDate,
      });
      return withNoStore(ok(reopened));
    }
    if (input.command === 'receiveCheque') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const cheque = await prisma.$transaction(
        (tx) => receiveNidhiChequeInstrumentInTx(tx, actor, rest),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ id: cheque.id, status: cheque.status }));
    }
    if (input.command === 'presentCheque') {
      const cheque = await prisma.$transaction(
        (tx) => presentNidhiChequeInstrumentInTx(tx, actor, input.chequeId),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ id: cheque.id, status: cheque.status }));
    }
    if (input.command === 'settleCheque') {
      const { matrix } = buildSandboxLedgerMatrixSummary();
      const { command: _cmd, workflowRequestId, decisionId: rawDecisionId, ...rest } = input;
      void _cmd;
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'chequeClear',
        expectedTarget: { chequeId: rest.chequeId },
      });
      const settled = await prisma.$transaction(
        (tx) => settleNidhiChequeInstrumentInTx(tx, actor, matrix, { ...rest, decisionId }),
        { isolationLevel: 'RepeatableRead' },
      );
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'chequeClear',
        subjectRef: rest.chequeId,
      });
      return withNoStore(ok({ id: settled.cheque.id, status: settled.status, replayed: settled.replayed }));
    }
    const closeDecisionId = await resolveDecisionIdForOperation(actor, {
      decisionId: input.closeDecisionId,
      workflowRequestId: input.workflowRequestId,
      operationKind: 'dayClose',
      expectedTarget: { businessDate: input.businessDate },
    });
    const closed = await prisma.$transaction(
      (tx) => executeNidhiBusinessDayCloseInTx(tx, actor, { ...input, closeDecisionId }),
      { isolationLevel: 'RepeatableRead' },
    );
    if (closed.status === 'CLOSED') {
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: closeDecisionId,
        operationKind: 'dayClose',
        subjectRef: input.businessDate,
      });
    }
    return withNoStore(ok(closed));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_TELLER_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
