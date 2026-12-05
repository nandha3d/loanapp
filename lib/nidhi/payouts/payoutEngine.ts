import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import {
  lockSandboxLedger,
  openSandboxLedgerPeriod,
  postNidhiSandboxEventInTx,
  requireNidhiSandboxDecision,
  reverseNidhiSandboxEventInTx,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiApprovalIntentRef, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { getActiveDepositReservation } from '../deposits/accountLocks';
import { contractedDepositQuote } from '../deposits/accounts';
import { depositCalendarDay } from '../deposits/calculation';
import { DepositDecimal } from '../deposits/terms';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

const rateSchema = z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/);

export const withholdingPolicyInputSchema = z.object({
  policyCode: nidhiReference,
  legislationRef: z.string().trim().min(3).max(191),
  residencyType: z.enum(['RESIDENT', 'NON_RESIDENT']),
  thresholdAmount: nidhiMoney,
  ratePct: rateSchema,
  missingPanRatePct: rateSchema,
  appliesFrom: z.iso.date(),
  appliesUntil: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export function proposeNidhiWithholdingPolicy(actor: Actor, input: z.input<typeof withholdingPolicyInputSchema>) {
  const parsed = withholdingPolicyInputSchema.parse(input);
  const from = depositCalendarDay(parsed.appliesFrom);
  const until = depositCalendarDay(parsed.appliesUntil);
  if (until <= from) throw new Error('NIDHI_WITHHOLDING_POLICY_WINDOW');
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    return tx.nidhiWithholdingPolicy.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        policyCode: parsed.policyCode,
        legislationRef: parsed.legislationRef,
        residencyType: parsed.residencyType,
        thresholdAmount: parsed.thresholdAmount,
        ratePct: parsed.ratePct,
        missingPanRatePct: parsed.missingPanRatePct,
        appliesFrom: from,
        appliesUntil: until,
        evidenceHash: parsed.evidenceHash,
        makerId: actor.userId,
      },
    });
  });
}

export function approveNidhiWithholdingPolicy(actor: Actor, policyId: string) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const policy = await tx.nidhiWithholdingPolicy.findFirstOrThrow({
      where: { id: policyId, tenantId: actor.tenantId, appType: actor.appType },
    });
    if (policy.approvedAt) {
      if (policy.checkerId === actor.userId) return policy;
      throw new Error('NIDHI_WITHHOLDING_ALREADY_APPROVED');
    }
    if (policy.makerId === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    return tx.nidhiWithholdingPolicy.update({
      where: { id: policy.id },
      data: { checkerId: actor.userId, approvedAt: new Date() },
    });
  });
}

export async function computeEntityWithholdingInTx(
  tx: Tx,
  actor: Pick<Actor, 'tenantId' | 'appType'>,
  input: {
    memberProfileId: string;
    grossAmount: string;
    asOfDate: Date;
    hasPan: boolean;
    residencyType?: 'RESIDENT' | 'NON_RESIDENT';
    rounding?: 'HALF_UP' | 'HALF_EVEN';
  },
) {
  const policy = await tx.nidhiWithholdingPolicy.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      residencyType: input.residencyType ?? 'RESIDENT',
      approvedAt: { not: null },
      appliesFrom: { lte: input.asOfDate },
      appliesUntil: { gt: input.asOfDate },
    },
    orderBy: { appliesFrom: 'desc' },
  });
  if (!policy) throw new Error('NIDHI_WITHHOLDING_POLICY_REQUIRED');

  // Entity-wide aggregate across all branches for this member / PAN
  const member = await tx.nidhiMemberProfile.findFirstOrThrow({
    where: { id: input.memberProfileId, tenantId: actor.tenantId, appType: actor.appType },
    select: { customerId: true },
  });
  const siblingMembers = await tx.nidhiMemberProfile.findMany({
    where: { tenantId: actor.tenantId, appType: actor.appType, customerId: member.customerId },
    select: { id: true },
  });
  const memberIds = siblingMembers.map((m) => m.id);

  const priorAgg = await tx.nidhiPayoutObligation.aggregate({
    where: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      memberProfileId: { in: memberIds },
      status: { in: ['APPROVED', 'SUBMITTED', 'CONFIRMED', 'SETTLED'] },
    },
    _sum: { grossAmount: true, taxAmount: true },
  });

  const gross = new DepositDecimal(input.grossAmount);
  const priorGross = new DepositDecimal(priorAgg._sum.grossAmount ?? 0);
  const priorTax = new DepositDecimal(priorAgg._sum.taxAmount ?? 0);
  const cumulativeGross = priorGross.plus(gross);
  const threshold = new DepositDecimal(policy.thresholdAmount);

  let tax = new DepositDecimal(0);
  if (cumulativeGross.gt(threshold)) {
    const rate = input.hasPan ? new DepositDecimal(policy.ratePct) : new DepositDecimal(policy.missingPanRatePct);
    const mode = input.rounding === 'HALF_EVEN' ? DepositDecimal.ROUND_HALF_EVEN : DepositDecimal.ROUND_HALF_UP;
    const totalExpectedTax = cumulativeGross.times(rate).div(100).toDecimalPlaces(2, mode);
    const incremental = totalExpectedTax.minus(priorTax);
    tax = incremental.gt(0) ? (incremental.gt(gross) ? gross : incremental) : new DepositDecimal(0);
  }
  const net = gross.minus(tax);
  return {
    policyId: policy.id,
    grossAmount: gross.toFixed(2),
    previouslyWithheld: priorTax.toFixed(2),
    taxAmount: tax.toFixed(2),
    netAmount: net.toFixed(2),
  };
}

export const previewPayoutsSchema = z.object({
  cutoffDate: z.iso.date(),
  cursor: nidhiReference.nullable().optional(),
  limit: z.number().int().min(1).max(200).default(100),
}).strict();

export function previewNidhiPeriodicPayouts(actor: Actor, input: z.input<typeof previewPayoutsSchema>) {
  const parsed = previewPayoutsSchema.parse(input);
  const cutoff = depositCalendarDay(parsed.cutoffDate);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };

  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const accounts = await tx.nidhiDepositAccount.findMany({
      where: {
        ...scope,
        kind: 'FD',
        status: 'active',
        ...(parsed.cursor ? { id: { gt: parsed.cursor } } : {}),
      },
      include: {
        productVersion: true,
        memberProfile: { include: { customer: { select: { name: true, pan: true } } } },
      },
      orderBy: { id: 'asc' },
      take: parsed.limit + 1,
    });
    const page = accounts.slice(0, parsed.limit);
    const eligible: Array<{
      accountId: string;
      accountNumber: string;
      memberProfileId: string;
      contractVersionId: string;
      periodCutoff: string;
      grossAmount: string;
      taxAmount: string;
      netAmount: string;
      previouslyWithheld: string;
      withholdingPolicyId: string;
      beneficiaryName: string;
    }> = [];
    const blocked: Array<{ accountId: string; accountNumber: string; reason: string }> = [];
    const skipped: Array<{ accountId: string; accountNumber: string; reason: string }> = [];

    for (const account of page) {
      const { terms, quote } = contractedDepositQuote(account);
      if (terms.payoutFrequency === 'MATURITY') {
        skipped.push({ accountId: account.id, accountNumber: account.accountNumber, reason: 'MATURITY_PAYOUT_ONLY' });
        continue;
      }
      const reservation = await getActiveDepositReservation(tx, scope, account.id);
      if (reservation && ['SETTLEMENT', 'RENEWAL'].includes(reservation.reservationType)) {
        blocked.push({ accountId: account.id, accountNumber: account.accountNumber, reason: 'RESERVED_FOR_SETTLEMENT' });
        continue;
      }
      const dueRows = quote.payouts.filter((p) => p.date <= parsed.cutoffDate);
      for (const due of dueRows) {
        const dueDate = depositCalendarDay(due.date);
        const existing = await tx.nidhiPayoutObligation.findUnique({
          where: {
            tenantId_appType_branchId_sourceType_sourceId_periodCutoff: {
              ...scope,
              sourceType: 'DEPOSIT_PERIOD',
              sourceId: account.id,
              periodCutoff: dueDate,
            },
          },
        });
        if (existing) {
          skipped.push({ accountId: account.id, accountNumber: account.accountNumber, reason: `OBLIGATION_${existing.status}` });
          continue;
        }
        try {
          const wh = await computeEntityWithholdingInTx(tx, actor, {
            memberProfileId: account.memberProfileId,
            grossAmount: due.grossInterest,
            asOfDate: cutoff,
            hasPan: Boolean(account.memberProfile.customer.pan),
            rounding: terms.rounding,
          });
          eligible.push({
            accountId: account.id,
            accountNumber: account.accountNumber,
            memberProfileId: account.memberProfileId,
            contractVersionId: account.productVersionId,
            periodCutoff: due.date,
            grossAmount: wh.grossAmount,
            taxAmount: wh.taxAmount,
            netAmount: wh.netAmount,
            previouslyWithheld: wh.previouslyWithheld,
            withholdingPolicyId: wh.policyId,
            beneficiaryName: account.memberProfile.customer.name,
          });
        } catch (err) {
          blocked.push({
            accountId: account.id,
            accountNumber: account.accountNumber,
            reason: err instanceof Error ? err.message : 'WITHHOLDING_BLOCKED',
          });
        }
      }
    }

    const totalGross = eligible.reduce((s, r) => s.plus(r.grossAmount), new DepositDecimal(0)).toFixed(2);
    const totalTax = eligible.reduce((s, r) => s.plus(r.taxAmount), new DepositDecimal(0)).toFixed(2);
    const totalNet = eligible.reduce((s, r) => s.plus(r.netAmount), new DepositDecimal(0)).toFixed(2);

    return {
      eligible,
      skipped,
      blocked,
      totals: { totalGross, totalTax, totalNet, count: eligible.length },
      nextCursor: accounts.length > parsed.limit ? page.at(-1)?.id ?? null : null,
    };
  });
}

export const createPayoutBatchSchema = z.object({
  batchKey: nidhiReference,
  businessDate: z.iso.date(),
  cutoffDate: z.iso.date(),
  leaseOwner: nidhiReference.optional(),
}).strict();

export function createNidhiPayoutBatch(actor: Actor, input: z.input<typeof createPayoutBatchSchema>) {
  const parsed = createPayoutBatchSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const bDate = sandboxLedgerBusinessDay(parsed.businessDate);
  const cutoff = depositCalendarDay(parsed.cutoffDate);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const existingBatch = await tx.nidhiPayoutBatch.findUnique({
      where: { tenantId_appType_branchId_batchKey: { ...scope, batchKey: parsed.batchKey } },
      include: { attempts: true },
    });
    if (existingBatch) return existingBatch;

    const accounts = await tx.nidhiDepositAccount.findMany({
      where: { ...scope, kind: 'FD', status: 'active' },
      include: {
        productVersion: true,
        memberProfile: { include: { customer: { select: { name: true, pan: true } } } },
      },
      orderBy: { id: 'asc' },
    });

    const items: Array<{
      obligationId: string;
      grossAmount: string;
      taxAmount: string;
      netAmount: string;
      beneficiaryName: string;
    }> = [];

    for (const account of accounts) {
      const { terms, quote } = contractedDepositQuote(account);
      if (terms.payoutFrequency === 'MATURITY') continue;
      const reservation = await getActiveDepositReservation(tx, scope, account.id);
      if (reservation && ['SETTLEMENT', 'RENEWAL'].includes(reservation.reservationType)) continue;

      for (const due of quote.payouts.filter((p) => p.date <= parsed.cutoffDate)) {
        const dueDate = depositCalendarDay(due.date);
        const existingObl = await tx.nidhiPayoutObligation.findUnique({
          where: {
            tenantId_appType_branchId_sourceType_sourceId_periodCutoff: {
              ...scope,
              sourceType: 'DEPOSIT_PERIOD',
              sourceId: account.id,
              periodCutoff: dueDate,
            },
          },
        });
        if (existingObl) continue;

        const wh = await computeEntityWithholdingInTx(tx, actor, {
          memberProfileId: account.memberProfileId,
          grossAmount: due.grossInterest,
          asOfDate: cutoff,
          hasPan: Boolean(account.memberProfile.customer.pan),
          rounding: terms.rounding,
        });

        const obl = await tx.nidhiPayoutObligation.create({
          data: {
            ...scope,
            sourceType: 'DEPOSIT_PERIOD',
            sourceId: account.id,
            periodCutoff: dueDate,
            memberProfileId: account.memberProfileId,
            accountId: account.id,
            contractVersionId: account.productVersionId,
            withholdingPolicyId: wh.policyId,
            grossAmount: wh.grossAmount,
            previouslyWithheld: wh.previouslyWithheld,
            taxAmount: wh.taxAmount,
            netAmount: wh.netAmount,
            beneficiarySnapshot: {
              memberProfileId: account.memberProfileId,
              name: account.memberProfile.customer.name,
            },
            status: 'DUE',
          },
        });
        items.push({
          obligationId: obl.id,
          grossAmount: wh.grossAmount,
          taxAmount: wh.taxAmount,
          netAmount: wh.netAmount,
          beneficiaryName: account.memberProfile.customer.name,
        });
      }
    }

    if (items.length === 0) throw new Error('NIDHI_PAYOUT_NO_ELIGIBLE_ITEMS');

    const totalGross = items.reduce((s, i) => s.plus(i.grossAmount), new DepositDecimal(0)).toFixed(2);
    const totalTax = items.reduce((s, i) => s.plus(i.taxAmount), new DepositDecimal(0)).toFixed(2);
    const totalNet = items.reduce((s, i) => s.plus(i.netAmount), new DepositDecimal(0)).toFixed(2);
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ ...scope, batchKey: parsed.batchKey, totalGross, totalTax, totalNet, items }))
      .digest('hex');

    const batch = await tx.nidhiPayoutBatch.create({
      data: {
        ...scope,
        batchKey: parsed.batchKey,
        payoutType: 'PERIODIC_INTEREST',
        businessDate: bDate,
        status: 'DRAFT',
        totalGross,
        totalTax,
        totalNet,
        itemCount: items.length,
        payloadHash,
        leaseOwner: parsed.leaseOwner ?? actor.userId,
        leaseExpiresAt: new Date(Date.now() + 15 * 60_000),
        makerId: actor.userId,
      },
    });

    for (const item of items) {
      await tx.nidhiPayoutAttempt.create({
        data: {
          ...scope,
          obligationId: item.obligationId,
          activeObligationId: item.obligationId,
          batchId: batch.id,
          attemptNo: 1,
          grossAmount: item.grossAmount,
          taxAmount: item.taxAmount,
          netAmount: item.netAmount,
          status: 'CREATED',
        },
      });
    }

    return tx.nidhiPayoutBatch.findUniqueOrThrow({
      where: { id: batch.id },
      include: { attempts: true },
    });
  });
}

export function nidhiPayoutBatchIntentRef(
  actor: Actor,
  batch: { id: string; batchKey: string; payloadHash: string; totalNet: Prisma.Decimal | string },
) {
  return nidhiApprovalIntentRef(actor, 'payInterest', batch.id, [
    batch.batchKey,
    batch.payloadHash,
    typeof batch.totalNet === 'string' ? batch.totalNet : batch.totalNet.toFixed(2),
  ]);
}

export function approveNidhiPayoutBatch(actor: Actor, batchId: string, expectedPayloadHash: string, decisionId: string) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const batch = await tx.nidhiPayoutBatch.findFirstOrThrow({
      where: { id: batchId, ...scope },
      include: { attempts: true },
    });
    if (batch.status === 'APPROVED' && batch.approvalDecisionId === decisionId) return batch;
    if (batch.status !== 'DRAFT') throw new Error('NIDHI_PAYOUT_BATCH_STATE');
    if (batch.payloadHash !== expectedPayloadHash) throw new Error('NIDHI_PAYOUT_BATCH_TAMPERED');

    await requireNidhiSandboxDecision(
      tx,
      actor,
      decisionId,
      batch.id,
      'payInterest',
      nidhiPayoutBatchIntentRef(actor, batch),
    );

    const obligationIds = batch.attempts.map((a) => a.obligationId);
    await tx.nidhiPayoutObligation.updateMany({
      where: { id: { in: obligationIds }, ...scope },
      data: { status: 'APPROVED' },
    });

    return tx.nidhiPayoutBatch.update({
      where: { id: batch.id },
      data: { status: 'APPROVED', checkerId: actor.userId, approvalDecisionId: decisionId },
      include: { attempts: true },
    });
  });
}

export async function confirmNidhiPayoutAttemptInTx(
  tx: Tx,
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: {
    attemptId: string;
    businessDate: string;
    decisionId: string;
    settlementLineId: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  await lockSandboxLedger(tx, actor);

  const attempt = await tx.nidhiPayoutAttempt.findFirstOrThrow({
    where: { id: input.attemptId, ...scope },
    include: { obligation: true, batch: true },
  });
  if (attempt.status === 'CONFIRMED') return attempt;
  if (!['CREATED', 'EXPORTED'].includes(attempt.status)) throw new Error('NIDHI_PAYOUT_ATTEMPT_STATE');
  if (!['APPROVED', 'EXPORTED', 'PARTIALLY_SETTLED'].includes(attempt.batch.status)) {
    throw new Error('NIDHI_PAYOUT_BATCH_STATE');
  }

  const bDate = sandboxLedgerBusinessDay(input.businessDate);
  await openSandboxLedgerPeriod(tx, actor, bDate);

  const components: Record<string, string> = { net: attempt.netAmount.toFixed(2) };
  if (attempt.taxAmount.gt(0)) components.withholding = attempt.taxAmount.toFixed(2);

  const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    kind: 'interest_paid',
    subjectRef: attempt.obligation.accountId ?? attempt.obligation.sourceId,
    sourceRef: `payout-att-${attempt.id}`.slice(0, 128),
    sequence: attempt.attemptNo,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    settlementLineId: input.settlementLineId,
    components,
  });

  await tx.nidhiPayoutObligation.update({
    where: { id: attempt.obligationId },
    data: { status: 'SETTLED' },
  });

  return tx.nidhiPayoutAttempt.update({
    where: { id: attempt.id },
    data: {
      status: 'CONFIRMED',
      activeObligationId: null,
      bankLineId: input.settlementLineId,
      financialEventId: event.id,
    },
  });
}

export async function recordNidhiPayoutReturnInTx(
  tx: Tx,
  actor: Actor,
  input: {
    attemptId: string;
    businessDate: string;
    decisionId: string;
    settlementLineId: string;
    reason: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  await lockSandboxLedger(tx, actor);

  const attempt = await tx.nidhiPayoutAttempt.findFirstOrThrow({
    where: { id: input.attemptId, ...scope },
    include: { obligation: true },
  });
  if (attempt.status === 'RETURNED') return attempt;
  if (attempt.status !== 'CONFIRMED' || !attempt.financialEventId) {
    throw new Error('NIDHI_PAYOUT_ATTEMPT_NOT_RETURNABLE');
  }

  const { event: revEvent } = await reverseNidhiSandboxEventInTx(tx, actor, {
    sourceRef: `payout-ret-${attempt.id}`.slice(0, 128),
    sequence: attempt.attemptNo,
    businessDate: input.businessDate,
    originalId: attempt.financialEventId,
    decisionId: input.decisionId,
    settlementLineId: input.settlementLineId,
  });

  await tx.nidhiPayoutObligation.update({
    where: { id: attempt.obligationId },
    data: { status: 'RETURNED' },
  });

  return tx.nidhiPayoutAttempt.update({
    where: { id: attempt.id },
    data: {
      status: 'RETURNED',
      activeObligationId: null,
      reversalEventId: revEvent.id,
      failureReason: input.reason,
    },
  });
}

export async function listNidhiPayoutBatches(actor: Actor) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const batches = await tx.nidhiPayoutBatch.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return batches.map((b) => ({
      id: b.id,
      batchKey: b.batchKey,
      payoutType: b.payoutType,
      businessDate: b.businessDate.toISOString().slice(0, 10),
      status: b.status,
      itemCount: b.itemCount,
      totalGross: b.totalGross.toFixed(2),
      totalTax: b.totalTax.toFixed(2),
      totalNet: b.totalNet.toFixed(2),
    }));
  });
}
