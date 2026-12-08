import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  lockSandboxLedger, postNidhiSandboxEventInTx, requireNidhiSandboxDecision, reverseNidhiSandboxEventInTx,
  runNidhiLedgerTransaction, sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import { requireSandboxMatrix, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiApprovalIntentRef, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { getNidhiDepositPositionInTx } from '../deposits/settlement';
import { DepositDecimal } from '../deposits/terms';
import { refreshNidhiPayoutBatch, requirePayoutAttemptBacking } from '../payouts/payoutEngine';

const splitSchema = z.object({ bankLineId: nidhiReference, attemptIds: z.array(nidhiReference).min(2).max(500) }).strict();
const settleSchema = splitSchema.extend({ approvalDecisionId: nidhiReference, decisionId: nidhiReference });
const returnSchema = z.object({
  eventId: z.uuid(), businessDate: z.iso.date(), settlementLineId: nidhiReference, decisionId: nidhiReference,
}).strict();

function getScope({ tenantId, appType, branchId }: NidhiPolicyActor) {
  return { tenantId, appType, branchId };
}

async function loadSplit(tx: Prisma.TransactionClient, actor: NidhiPolicyActor, input: z.infer<typeof splitSchema>) {
  const scope = getScope(actor);
  const line = await tx.bankStatementLine.findFirstOrThrow({ where: {
    id: input.bankLineId, matchedJournalLineId: null, status: 'unmatched',
    statement: { bankAccount: { ...scope, isActive: true } },
  } });
  const attempts = await tx.nidhiPayoutAttempt.findMany({
    where: { ...scope, id: { in: input.attemptIds }, status: { in: ['EXPORTED', 'UNKNOWN'] },
      bankLineId: null, financialEventId: null, splitSettlementEventId: null, splitMapping: { is: null } },
    include: { batch: true, obligation: true }, orderBy: { id: 'asc' },
  });
  if (attempts.length !== input.attemptIds.length || attempts.some((attempt) =>
    attempt.activeObligationId !== attempt.obligationId || !['APPROVED', 'UNKNOWN'].includes(attempt.obligation.status) ||
    !['EXPORTED', 'PARTIALLY_SETTLED', 'RECONCILIATION_REQUIRED'].includes(attempt.batch.status) || attempt.netAmount.lte(0))) {
    throw new Error('NIDHI_BANK_SPLIT_ATTEMPT_INVALID');
  }
  const net = attempts.reduce((sum, attempt) => sum.plus(attempt.netAmount), new DepositDecimal(0));
  const tax = attempts.reduce((sum, attempt) => sum.plus(attempt.taxAmount), new DepositDecimal(0));
  if (!net.eq(line.debit) || !line.credit.eq(0)) throw new Error('NIDHI_BANK_SPLIT_MISMATCH');
  const sourceRef = nidhiReference.parse(line.reference);
  const subjectRef = `bank-split-${createHash('sha256').update(line.id).digest('hex')}`;
  const businessDate = line.postingDate.toISOString().slice(0, 10);
  const components: Record<string, string> = { net: net.toFixed(2) };
  if (tax.gt(0)) components.withholding = tax.toFixed(2);
  const identity = attempts.map((a) => [a.id, a.obligationId, a.attemptNo, a.grossAmount.toFixed(2), a.taxAmount.toFixed(2), a.netAmount.toFixed(2)]);
  const intentRef = nidhiApprovalIntentRef(actor, 'payInterest', subjectRef, [line.id, sourceRef, businessDate,
    createHash('sha256').update(JSON.stringify(identity)).digest('hex')]);
  return { attempts, intentRef, draft: { kind: 'interest_paid' as const, subjectRef, sourceRef, sequence: 1, businessDate, components } };
}

export function quoteNidhiBankSplit(actor: NidhiPolicyActor, input: z.input<typeof splitSchema>) {
  const parsed = splitSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const { intentRef, draft } = await loadSplit(tx, actor, parsed);
    return { intentRef, draft };
  });
}

export function settleNidhiBankSplit(actor: NidhiPolicyActor, matrix: NidhiPostingMatrix, input: z.input<typeof settleSchema>) {
  const parsed = settleSchema.parse(input);
  const scope = getScope(actor);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const existing = await tx.nidhiFinancialEvent.findFirst({ where: { ...scope, bankEvidenceId: parsed.bankLineId },
      include: { splitPayoutAttempts: { where: scope, include: { splitMapping: true }, orderBy: { id: 'asc' } } },
    });
    if (existing) {
      const requested = [...parsed.attemptIds].sort();
      if (existing.policyDecisionId !== parsed.decisionId || existing.matrixHash !== requireSandboxMatrix(matrix) ||
          existing.splitPayoutAttempts.length !== requested.length ||
          existing.splitPayoutAttempts.some((row, i) => row.id !== requested[i] || row.splitMapping?.approvalDecisionId !== parsed.approvalDecisionId)) {
        throw new Error('NIDHI_BANK_SPLIT_REPLAY_CONFLICT');
      }
      return { eventId: existing.id, replayed: true };
    }
    const split = await loadSplit(tx, actor, parsed);
    const makerId = await requireNidhiSandboxDecision(tx, actor, parsed.approvalDecisionId, split.draft.subjectRef, 'payInterest', split.intentRef);
    const businessDate = sandboxLedgerBusinessDay(split.draft.businessDate);
    const byAccount = new Map<string, InstanceType<typeof DepositDecimal>>();
    for (const attempt of split.attempts) {
      await requirePayoutAttemptBacking(tx, actor, attempt, businessDate);
      const accountId = attempt.obligation.accountId!;
      byAccount.set(accountId, (byAccount.get(accountId) ?? new DepositDecimal(0)).plus(attempt.grossAmount));
    }
    for (const [accountId, gross] of byAccount) {
      const position = await getNidhiDepositPositionInTx(tx, actor, accountId, businessDate);
      if (gross.gt(new DepositDecimal(position.recognizedGrossAccrual).minus(position.interestAlreadyPaid))) {
        throw new Error('NIDHI_PAYOUT_ACCRUED_LIABILITY_REQUIRED');
      }
    }
    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      ...split.draft, decisionId: parsed.decisionId, settlementLineId: parsed.bankLineId,
    });
    for (const attempt of split.attempts) {
      await tx.nidhiBankSplitMapping.create({ data: {
        ...scope, bankLineId: parsed.bankLineId, payoutAttemptId: attempt.id, amount: attempt.netAmount,
        makerId, checkerId: actor.userId, approvalDecisionId: parsed.approvalDecisionId,
      } });
      await tx.nidhiPayoutAttempt.update({ where: { id: attempt.id }, data: {
        status: 'CONFIRMED', activeObligationId: null, splitSettlementEventId: event.id,
      } });
      await tx.nidhiPayoutObligation.update({ where: { id: attempt.obligationId }, data: { status: 'SETTLED' } });
    }
    for (const batchId of new Set(split.attempts.map(({ batchId }) => batchId))) await refreshNidhiPayoutBatch(tx, scope, batchId);
    return { eventId: event.id, replayed: false };
  });
}

export function nidhiBankSplitReturnSourceRef(eventId: string) {
  return `payout-split-return-${eventId}`;
}

export function returnNidhiBankSplit(actor: NidhiPolicyActor, input: z.input<typeof returnSchema>) {
  const parsed = returnSchema.parse(input);
  const scope = getScope(actor);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const original = await tx.nidhiFinancialEvent.findFirstOrThrow({ where: { id: parsed.eventId, ...scope },
      include: { splitPayoutAttempts: { where: scope }, reversal: true },
    });
    if (original.splitPayoutAttempts.length < 2) throw new Error('NIDHI_BANK_SPLIT_RETURN_REQUIRED');
    if (original.reversal) {
      if (original.reversal.policyDecisionId !== parsed.decisionId || original.reversal.bankEvidenceId !== parsed.settlementLineId ||
          original.reversal.businessDate.getTime() !== sandboxLedgerBusinessDay(parsed.businessDate).getTime()) {
        throw new Error('NIDHI_BANK_SPLIT_RETURN_CONFLICT');
      }
      return { eventId: original.reversal.id, replayed: true };
    }
    if (original.splitPayoutAttempts.some((row) => row.status !== 'CONFIRMED')) throw new Error('NIDHI_BANK_SPLIT_RETURN_REQUIRED');
    const { event } = await reverseNidhiSandboxEventInTx(tx, actor, {
      originalId: original.id, sourceRef: nidhiBankSplitReturnSourceRef(original.id), sequence: 1,
      businessDate: parsed.businessDate, decisionId: parsed.decisionId, settlementLineId: parsed.settlementLineId,
    }, { allowPayoutSplitReversal: true });
    for (const attempt of original.splitPayoutAttempts) {
      await tx.nidhiPayoutAttempt.update({ where: { id: attempt.id }, data: { status: 'RETURNED' } });
      await tx.nidhiPayoutObligation.update({ where: { id: attempt.obligationId }, data: { status: 'RETURNED' } });
    }
    for (const batchId of new Set(original.splitPayoutAttempts.map(({ batchId }) => batchId))) await refreshNidhiPayoutBatch(tx, scope, batchId);
    return { eventId: event.id, replayed: false };
  });
}
