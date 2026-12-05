import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import {
  lockSandboxLedger,
  openSandboxLedgerPeriod,
  postNidhiSandboxEventInTx,
  requireNidhiSandboxDecision,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiApprovalIntentRef, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { requireNidhiDepositShareEligibility } from '../membership/members';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import {
  assertNidhiDepositUnencumberedInTx,
  getActiveDepositReservation,
  lockNidhiMemberAndDeposits,
  releaseNidhiDepositReservationInTx,
  reserveNidhiDepositInTx,
} from './accountLocks';
import { assertNidhiDepositCapacity, contractedDepositQuote, scopedDepositAccount } from './accounts';
import { effectiveAccrualsByCutoff } from './accrual';
import { actualDepositInterest, depositCalendarDay } from './calculation';
import { quoteNidhiDepositInTx } from './products';
import { DepositDecimal, depositMonths } from './terms';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

const dayMs = 86_400_000;

export const settlementTypeSchema = z.enum([
  'MATURITY',
  'PREMATURE_CLOSURE',
  'DECEASED_CLAIM',
  'RENEWAL',
]);

export const closureRuleSchema = z.object({
  minLockInMonths: z.number().int().min(0).max(120),
  noInterestBeforeMonths: z.number().int().min(0).max(120),
  penaltyRateReductionPct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
}).strict();

export const quoteSettlementInputSchema = z.object({
  accountId: nidhiReference,
  requestKey: nidhiReference,
  settlementType: settlementTypeSchema,
  requestedDate: z.iso.date(),
  businessDate: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
  policyVersionId: nidhiReference,
  closureRule: closureRuleSchema.optional(),
  taxWithheld: nidhiMoney.optional(),
  claimantName: z.string().trim().min(2).max(191).optional(),
  claimantRelation: z.string().trim().min(2).max(64).optional(),
  claimDisputed: z.boolean().optional(),
}).strict();

export type QuoteNidhiSettlementInput = z.input<typeof quoteSettlementInputSchema>;

function wholeElapsedMonths(from: Date, to: Date): number {
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

export async function getNidhiDepositPositionInTx(
  tx: Tx,
  actor: Pick<Actor, 'tenantId' | 'appType' | 'branchId'>,
  accountId: string,
  asOfDate: Date,
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const account = await scopedDepositAccount(tx, actor as Actor, accountId);
  const { terms, quote } = contractedDepositQuote(account);

  const contributions = await tx.nidhiDepositContribution.findMany({
    where: {
      ...scope,
      accountId,
      valueDate: { lte: asOfDate },
      event: { ...scope, businessDate: { lte: asOfDate }, reversal: { is: null } },
    },
    select: { id: true, amount: true, valueDate: true },
    orderBy: { valueDate: 'asc' },
  });

  const fundedPrincipal = contributions.reduce(
    (sum, row) => sum.plus(row.amount),
    new DepositDecimal(0),
  );

  const cutoffs = await effectiveAccrualsByCutoff(tx, actor, accountId);
  const recognizedGrossAccrual = cutoffs
    .filter((c) => c.through <= asOfDate.toISOString().slice(0, 10))
    .reduce((sum, c) => sum.plus(c.effectiveAmount), new DepositDecimal(0));

  const paidEvents = await tx.nidhiFinancialEvent.findMany({
    where: {
      ...scope,
      subjectRef: accountId,
      kind: { in: ['interest_paid', 'interest_capitalized'] },
      businessDate: { lte: asOfDate },
      reversal: { is: null },
    },
    include: { journal: { include: { lines: true } } },
  });

  let interestAlreadyPaid = new DepositDecimal(0);
  for (const ev of paidEvents) {
    const alloc = Array.isArray(ev.allocation) ? (ev.allocation as Array<{ component?: string; amount?: string }>) : [];
    for (const item of alloc) {
      if (item.amount && (item.component === 'net' || item.component === 'withholding' || item.component === 'interest')) {
        interestAlreadyPaid = interestAlreadyPaid.plus(item.amount);
      }
    }
  }

  const activeReservation = await getActiveDepositReservation(tx, scope, accountId);

  return {
    account,
    terms,
    quote,
    contributions: contributions.map((c) => ({
      id: c.id,
      valueDate: c.valueDate.toISOString().slice(0, 10),
      amount: c.amount.toFixed(2),
    })),
    fundedPrincipal: fundedPrincipal.toFixed(2),
    recognizedGrossAccrual: recognizedGrossAccrual.toFixed(2),
    interestAlreadyPaid: interestAlreadyPaid.toFixed(2),
    activeReservation,
  };
}

async function computeSettlementQuote(tx: Tx, actor: Actor, input: z.infer<typeof quoteSettlementInputSchema>) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const reqDate = depositCalendarDay(input.requestedDate);
  const bDate = sandboxLedgerBusinessDay(input.businessDate);

  const accountMeta = await scopedDepositAccount(tx, actor, input.accountId);
  await lockNidhiMemberAndDeposits(tx, scope, accountMeta.memberProfileId, [input.accountId]);
  await assertNidhiDepositUnencumberedInTx(tx, scope, input.accountId);

  const pos = await getNidhiDepositPositionInTx(tx, actor, input.accountId, reqDate);
  if (pos.account.status !== 'active') throw new Error('NIDHI_SETTLEMENT_ACCOUNT_STATE');
  const fundedPrincipal = new DepositDecimal(pos.fundedPrincipal);
  if (!fundedPrincipal.gt(0)) throw new Error('NIDHI_SETTLEMENT_UNFUNDED');

  const elapsedDays = Math.max(0, Math.round((reqDate.getTime() - pos.account.openedOn.getTime()) / dayMs));
  const elapsedMonths = wholeElapsedMonths(pos.account.openedOn, reqDate);
  const taxWithheld = new DepositDecimal(input.taxWithheld ?? '0.00');
  const interestAlreadyPaid = new DepositDecimal(pos.interestAlreadyPaid);

  let status: 'QUOTED' | 'REVIEW_REQUIRED' = 'QUOTED';
  let reviewReason: string | null = null;
  let eligibleRate = new DepositDecimal(pos.quote.annualRate);
  let grossEarned = new DepositDecimal(0);

  if (input.settlementType === 'MATURITY' || input.settlementType === 'RENEWAL') {
    if (reqDate < pos.account.maturityDate) throw new Error('NIDHI_SETTLEMENT_NOT_MATURED');
    grossEarned = pos.terms.calculation === 'SIMPLE_EQUAL_MONTHS'
      ? new DepositDecimal(pos.quote.grossInterest)
      : actualDepositInterest(
          pos.contributions,
          pos.quote.maturityDate,
          eligibleRate.toFixed(6),
          pos.terms.rounding,
        );
  } else if (input.settlementType === 'PREMATURE_CLOSURE') {
    if (reqDate >= pos.account.maturityDate) throw new Error('NIDHI_SETTLEMENT_ALREADY_MATURED');
    if (!input.closureRule) {
      status = 'REVIEW_REQUIRED';
      reviewReason = 'SIGNED_CLOSURE_POLICY_REQUIRED';
    } else {
      if (elapsedMonths < input.closureRule.minLockInMonths) {
        throw new Error('NIDHI_SETTLEMENT_LOCKIN_BLOCKED');
      }
      if (elapsedMonths < input.closureRule.noInterestBeforeMonths) {
        eligibleRate = new DepositDecimal(0);
        grossEarned = new DepositDecimal(0);
      } else {
        const reduced = eligibleRate.minus(input.closureRule.penaltyRateReductionPct);
        eligibleRate = reduced.gt(0) ? reduced : new DepositDecimal(0);
        grossEarned = actualDepositInterest(
          pos.contributions,
          input.requestedDate,
          eligibleRate.toFixed(6),
          pos.terms.rounding,
        );
      }
    }
  } else if (input.settlementType === 'DECEASED_CLAIM') {
    if (input.claimDisputed || !input.claimantName || !input.claimantRelation) {
      status = 'REVIEW_REQUIRED';
      reviewReason = input.claimDisputed ? 'DECEASED_CLAIM_DISPUTED' : 'DECEASED_CLAIM_EVIDENCE_REQUIRED';
    } else {
      grossEarned = actualDepositInterest(
        pos.contributions,
        input.requestedDate,
        eligibleRate.toFixed(6),
        pos.terms.rounding,
      );
    }
  }

  let excessInterestRecovery = new DepositDecimal(0);
  let unpaidInterest = new DepositDecimal(0);
  if (status === 'QUOTED') {
    if (interestAlreadyPaid.gt(grossEarned)) {
      excessInterestRecovery = interestAlreadyPaid.minus(grossEarned);
    } else {
      unpaidInterest = grossEarned.minus(interestAlreadyPaid);
    }
  }

  const netPayable = status === 'QUOTED'
    ? fundedPrincipal.plus(unpaidInterest).minus(excessInterestRecovery).minus(taxWithheld)
    : new DepositDecimal(0);
  if (netPayable.lt(0)) throw new Error('NIDHI_SETTLEMENT_NEGATIVE_PAYABLE');

  const quoteHash = createHash('sha256')
    .update(JSON.stringify({
      ...scope,
      accountId: input.accountId,
      settlementType: input.settlementType,
      requestedDate: input.requestedDate,
      businessDate: input.businessDate,
      fundedPrincipal: fundedPrincipal.toFixed(2),
      grossEarnedInterest: grossEarned.toFixed(2),
      interestAlreadyPaid: interestAlreadyPaid.toFixed(2),
      excessInterestRecovery: excessInterestRecovery.toFixed(2),
      taxWithheld: taxWithheld.toFixed(2),
      netPayable: netPayable.toFixed(2),
      eligibleRate: eligibleRate.toFixed(6),
      status,
      reviewReason,
    }))
    .digest('hex');

  return {
    account: pos.account,
    reqDate,
    bDate,
    status,
    reviewReason,
    fundedPrincipal: fundedPrincipal.toFixed(2),
    grossEarnedInterest: grossEarned.toFixed(2),
    interestAlreadyPaid: interestAlreadyPaid.toFixed(2),
    unpaidInterest: unpaidInterest.toFixed(2),
    excessInterestRecovery: excessInterestRecovery.toFixed(2),
    taxWithheld: taxWithheld.toFixed(2),
    netPayable: netPayable.toFixed(2),
    eligibleRate: eligibleRate.toFixed(6),
    elapsedDays,
    elapsedMonths,
    quoteHash,
  };
}

export function quoteNidhiSettlement(actor: Actor, input: QuoteNidhiSettlementInput) {
  const parsed = quoteSettlementInputSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const existing = await tx.nidhiDepositSettlement.findUnique({
      where: {
        tenantId_appType_branchId_accountId_requestKey: {
          ...scope,
          accountId: parsed.accountId,
          requestKey: parsed.requestKey,
        },
      },
    });
    const computed = await computeSettlementQuote(tx, actor, parsed);
    if (existing) {
      if (existing.quoteHash !== computed.quoteHash) throw new Error('NIDHI_SETTLEMENT_REQUEST_CONFLICT');
      return existing;
    }
    return tx.nidhiDepositSettlement.create({
      data: {
        ...scope,
        accountId: parsed.accountId,
        requestKey: parsed.requestKey,
        settlementType: parsed.settlementType,
        status: computed.status,
        requestedDate: computed.reqDate,
        businessDate: computed.bDate,
        fundedPrincipal: computed.fundedPrincipal,
        grossEarnedInterest: computed.grossEarnedInterest,
        interestAlreadyPaid: computed.interestAlreadyPaid,
        excessInterestRecovery: computed.excessInterestRecovery,
        taxWithheld: computed.taxWithheld,
        netPayable: computed.netPayable,
        eligibleRate: computed.eligibleRate,
        elapsedDays: computed.elapsedDays,
        elapsedMonths: computed.elapsedMonths,
        policyVersionId: parsed.policyVersionId,
        quoteHash: computed.quoteHash,
        evidenceHash: parsed.evidenceHash,
        reviewReason: computed.reviewReason,
        claimantName: parsed.claimantName ?? null,
        claimantRelation: parsed.claimantRelation ?? null,
        nomineeRevision: computed.account.nomineeRevision,
        makerId: actor.userId,
      },
    });
  });
}

export function nidhiSettlementApprovalIntentRef(
  actor: Actor,
  settlement: {
    id: string;
    accountId: string;
    settlementType: string;
    netPayable: Prisma.Decimal | string;
    quoteHash: string;
    evidenceHash: string;
  },
) {
  return nidhiApprovalIntentRef(actor, settlement.settlementType === 'RENEWAL' ? 'renewDeposit' : 'closeDeposit', settlement.accountId, [
    settlement.id,
    settlement.settlementType,
    typeof settlement.netPayable === 'string' ? settlement.netPayable : settlement.netPayable.toFixed(2),
    settlement.quoteHash,
    settlement.evidenceHash,
  ]);
}

const executeSettlementSchema = z.object({
  settlementId: nidhiReference,
  expectedQuoteHash: nidhiEvidenceHash,
  businessDate: z.iso.date(),
  decisionId: nidhiReference,
  closureRule: closureRuleSchema.optional(),
  unclaimed: z.boolean().optional(),
  unclaimedDecisionId: nidhiReference.optional(),
}).strict();

export async function executeNidhiSettlementInTx(
  tx: Tx,
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof executeSettlementSchema>,
) {
  const parsed = executeSettlementSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  await lockSandboxLedger(tx, actor);

  const settlement = await tx.nidhiDepositSettlement.findFirstOrThrow({
    where: { id: parsed.settlementId, ...scope },
  });
  if (settlement.approvalDecisionId === parsed.decisionId && ['PAYMENT_PENDING', 'PAID', 'CLOSED'].includes(settlement.status)) {
    return { settlement, replayed: true };
  }
  if (settlement.status !== 'QUOTED') throw new Error('NIDHI_SETTLEMENT_STATE');
  if (settlement.settlementType === 'RENEWAL') throw new Error('NIDHI_SETTLEMENT_USE_RENEWAL');
  if (settlement.quoteHash !== parsed.expectedQuoteHash) throw new Error('NIDHI_SETTLEMENT_STALE_QUOTE');

  const bDate = sandboxLedgerBusinessDay(parsed.businessDate);
  await openSandboxLedgerPeriod(tx, actor, bDate);

  const recomputed = await computeSettlementQuote(tx, actor, {
    accountId: settlement.accountId,
    requestKey: settlement.requestKey,
    settlementType: settlementTypeSchema.parse(settlement.settlementType),
    requestedDate: settlement.requestedDate.toISOString().slice(0, 10),
    businessDate: settlement.businessDate.toISOString().slice(0, 10),
    evidenceHash: settlement.evidenceHash,
    policyVersionId: settlement.policyVersionId,
    closureRule: parsed.closureRule,
    taxWithheld: settlement.taxWithheld.toFixed(2),
    claimantName: settlement.claimantName ?? undefined,
    claimantRelation: settlement.claimantRelation ?? undefined,
  });
  if (recomputed.quoteHash !== settlement.quoteHash) throw new Error('NIDHI_SETTLEMENT_STALE_QUOTE');

  await reserveNidhiDepositInTx(tx, actor, {
    accountId: settlement.accountId,
    reservationType: 'SETTLEMENT',
    referenceId: settlement.id,
    amount: settlement.netPayable.toFixed(2),
    status: 'ACTIVE',
  });

  const maturedKind = recomputed.account.kind === 'FD' ? 'fd_matured' : 'rd_matured';
  const unpaidInterest = new DepositDecimal(recomputed.unpaidInterest);
  const netPrincipalTransfer = new DepositDecimal(recomputed.fundedPrincipal).minus(recomputed.excessInterestRecovery);

  const components: Record<string, string> = {
    principal: netPrincipalTransfer.toFixed(2),
  };
  if (unpaidInterest.gt(0)) {
    components.interest = unpaidInterest.toFixed(2);
  }

  const { event: liabilityEvent } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    kind: maturedKind,
    subjectRef: settlement.accountId,
    sourceRef: `settle-liab-${settlement.id}`.slice(0, 128),
    sequence: 1,
    businessDate: parsed.businessDate,
    decisionId: parsed.decisionId,
    components,
  });

  if (parsed.unclaimed) {
    if (!parsed.unclaimedDecisionId) throw new Error('NIDHI_LEDGER_POLICY_REQUIRED');
    await postNidhiSandboxEventInTx(tx, actor, matrix, {
      kind: 'maturity_unclaimed',
      subjectRef: settlement.accountId,
      sourceRef: `settle-unclaimed-${settlement.id}`.slice(0, 128),
      sequence: 1,
      businessDate: parsed.businessDate,
      decisionId: parsed.unclaimedDecisionId,
      components: { amount: settlement.netPayable.toFixed(2) },
    });
  }

  await tx.nidhiDepositAccount.update({
    where: { id: settlement.accountId, ...scope },
    data: { status: settlement.settlementType === 'MATURITY' ? 'matured' : 'closing' },
  });

  const updated = await tx.nidhiDepositSettlement.update({
    where: { id: settlement.id },
    data: {
      status: 'PAYMENT_PENDING',
      checkerId: actor.userId,
      approvalDecisionId: parsed.decisionId,
      liabilityEventId: liabilityEvent.id,
    },
  });

  return { settlement: updated, replayed: false };
}

export function executeNidhiSettlement(
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof executeSettlementSchema>,
) {
  return runNidhiLedgerTransaction((tx) => executeNidhiSettlementInTx(tx, actor, matrix, input));
}

const settlePayoutSchema = z.object({
  settlementId: nidhiReference,
  businessDate: z.iso.date(),
  decisionId: nidhiReference,
  settlementLineId: nidhiReference,
}).strict();

export async function settleNidhiMaturityPayoutInTx(
  tx: Tx,
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof settlePayoutSchema>,
) {
  const parsed = settlePayoutSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  await lockSandboxLedger(tx, actor);

  const settlement = await tx.nidhiDepositSettlement.findFirstOrThrow({
    where: { id: parsed.settlementId, ...scope },
  });
  if (settlement.status === 'PAID' || settlement.status === 'CLOSED') {
    return { settlement, replayed: true };
  }
  if (settlement.status !== 'PAYMENT_PENDING') throw new Error('NIDHI_SETTLEMENT_STATE');

  await lockNidhiMemberAndDeposits(tx, scope, (await scopedDepositAccount(tx, actor, settlement.accountId)).memberProfileId, [settlement.accountId]);

  const { event: payoutEvent } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    kind: 'maturity_paid',
    subjectRef: settlement.accountId,
    sourceRef: `settle-pay-${settlement.id}`.slice(0, 128),
    sequence: 1,
    businessDate: parsed.businessDate,
    decisionId: parsed.decisionId,
    settlementLineId: parsed.settlementLineId,
    components: { amount: settlement.netPayable.toFixed(2) },
  });

  await releaseNidhiDepositReservationInTx(tx, actor, {
    accountId: settlement.accountId,
    reservationType: 'SETTLEMENT',
    referenceId: settlement.id,
    terminalStatus: 'CONSUMED',
    releaseRef: payoutEvent.id,
  });

  await tx.nidhiDepositAccount.update({
    where: { id: settlement.accountId, ...scope },
    data: { status: 'closed' },
  });

  const updated = await tx.nidhiDepositSettlement.update({
    where: { id: settlement.id },
    data: { status: 'PAID', payoutEventId: payoutEvent.id },
  });

  return { settlement: updated, replayed: false };
}

export function settleNidhiMaturityPayout(
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof settlePayoutSchema>,
) {
  return runNidhiLedgerTransaction((tx) => settleNidhiMaturityPayoutInTx(tx, actor, matrix, input));
}

const renewalSchema = z.object({
  settlementId: nidhiReference,
  expectedQuoteHash: nidhiEvidenceHash,
  businessDate: z.iso.date(),
  newProductCode: nidhiReference,
  tenureMonths: depositMonths,
  newEvidenceHash: nidhiEvidenceHash,
  liabilityDecisionId: nidhiReference,
  renewalDecisionId: nidhiReference,
}).strict();

export async function executeNidhiDepositRenewalInTx(
  tx: Tx,
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof renewalSchema>,
) {
  const parsed = renewalSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  await lockSandboxLedger(tx, actor);

  const settlement = await tx.nidhiDepositSettlement.findFirstOrThrow({
    where: { id: parsed.settlementId, ...scope },
  });
  if (settlement.status === 'CLOSED' && settlement.renewedAccountId) {
    return { settlement, renewedAccountId: settlement.renewedAccountId, replayed: true };
  }
  if (settlement.settlementType !== 'RENEWAL' || settlement.status !== 'QUOTED') {
    throw new Error('NIDHI_SETTLEMENT_STATE');
  }
  if (settlement.quoteHash !== parsed.expectedQuoteHash) throw new Error('NIDHI_SETTLEMENT_STALE_QUOTE');

  const bDate = sandboxLedgerBusinessDay(parsed.businessDate);
  await openSandboxLedgerPeriod(tx, actor, bDate);

  const oldAccount = await scopedDepositAccount(tx, actor, settlement.accountId);
  await lockNidhiMemberAndDeposits(tx, scope, oldAccount.memberProfileId, [oldAccount.id]);
  await assertNidhiDepositUnencumberedInTx(tx, scope, oldAccount.id);

  const { termsId, shares } = await requireNidhiDepositShareEligibility(tx, actor, oldAccount.memberProfileId, 'FD');
  const quoted = await quoteNidhiDepositInTx(tx, actor, parsed.newProductCode, {
    openedOn: parsed.businessDate,
    tenureMonths: parsed.tenureMonths,
    amount: settlement.netPayable.toFixed(2),
  });
  if (quoted.kind !== 'FD') throw new Error('NIDHI_DEPOSIT_TERMS_UNSUPPORTED');

  // Transferring existing liability into a renewed FD adds zero net company-wide deposit liability.
  await assertNidhiDepositCapacity(tx, actor, matrix, new DepositDecimal(0));

  await reserveNidhiDepositInTx(tx, actor, {
    accountId: oldAccount.id,
    reservationType: 'RENEWAL',
    referenceId: settlement.id,
    amount: settlement.netPayable.toFixed(2),
    status: 'ACTIVE',
  });

  const maturedKind = oldAccount.kind === 'FD' ? 'fd_matured' : 'rd_matured';
  const unpaidInterest = new DepositDecimal(settlement.grossEarnedInterest).minus(settlement.interestAlreadyPaid);
  const liabComponents: Record<string, string> = { principal: settlement.fundedPrincipal.toFixed(2) };
  if (unpaidInterest.gt(0)) liabComponents.interest = unpaidInterest.toFixed(2);

  const { event: liabilityEvent } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    kind: maturedKind,
    subjectRef: oldAccount.id,
    sourceRef: `renew-liab-${settlement.id}`.slice(0, 128),
    sequence: 1,
    businessDate: parsed.businessDate,
    decisionId: parsed.liabilityDecisionId,
    components: liabComponents,
  });

  const { event: renewalEvent } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    kind: 'deposit_renewal_transfer',
    subjectRef: oldAccount.id,
    sourceRef: `renew-xfer-${settlement.id}`.slice(0, 128),
    sequence: 1,
    businessDate: parsed.businessDate,
    decisionId: parsed.renewalDecisionId,
    components: { principal: settlement.netPayable.toFixed(2) },
  });

  const newAccount = await tx.nidhiDepositAccount.create({
    data: {
      ...scope,
      memberProfileId: oldAccount.memberProfileId,
      productVersionId: quoted.versionId,
      shareTermsId: termsId,
      eligibleShareCount: shares,
      nomineeRevision: oldAccount.nomineeRevision,
      accountNumber: randomUUID(),
      requestKey: `renew-${settlement.id}`.slice(0, 128),
      kind: 'FD',
      status: 'active',
      openedOn: bDate,
      maturityDate: depositCalendarDay(quoted.quote.maturityDate),
      tenureMonths: parsed.tenureMonths,
      contractedAmount: settlement.netPayable,
      annualRate: quoted.quote.annualRate,
      quoteHash: quoted.quoteHash,
      evidenceHash: parsed.newEvidenceHash,
      makerId: settlement.makerId,
      checkerId: actor.userId,
      approvedAt: new Date(),
    },
  });

  await tx.nidhiDepositContribution.create({
    data: {
      ...scope,
      accountId: newAccount.id,
      requestKey: 'fd-renewal-transfer',
      amount: settlement.netPayable,
      valueDate: bDate,
      eventId: renewalEvent.id,
    },
  });

  await releaseNidhiDepositReservationInTx(tx, actor, {
    accountId: oldAccount.id,
    reservationType: 'RENEWAL',
    referenceId: settlement.id,
    terminalStatus: 'CONSUMED',
    releaseRef: renewalEvent.id,
  });

  await tx.nidhiDepositAccount.update({
    where: { id: oldAccount.id, ...scope },
    data: { status: 'closed' },
  });

  const updated = await tx.nidhiDepositSettlement.update({
    where: { id: settlement.id },
    data: {
      status: 'CLOSED',
      checkerId: actor.userId,
      approvalDecisionId: parsed.renewalDecisionId,
      liabilityEventId: liabilityEvent.id,
      payoutEventId: renewalEvent.id,
      renewedAccountId: newAccount.id,
    },
  });

  return { settlement: updated, renewedAccountId: newAccount.id, replayed: false };
}

export function executeNidhiDepositRenewal(
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof renewalSchema>,
) {
  return runNidhiLedgerTransaction((tx) => executeNidhiDepositRenewalInTx(tx, actor, matrix, input));
}

export async function listNidhiSettlements(actor: Actor, accountId?: string) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const rows = await tx.nidhiDepositSettlement.findMany({
      where: { ...scope, ...(accountId ? { accountId } : {}) },
      include: {
        account: { select: { accountNumber: true, kind: true, memberProfile: { select: { memberNumber: true } } } },
        renewedAccount: { select: { accountNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      accountId: row.accountId,
      accountNumber: row.account.accountNumber,
      kind: row.account.kind,
      memberNumber: row.account.memberProfile.memberNumber,
      settlementType: row.settlementType,
      status: row.status,
      requestedDate: row.requestedDate.toISOString().slice(0, 10),
      fundedPrincipal: row.fundedPrincipal.toFixed(2),
      grossEarnedInterest: row.grossEarnedInterest.toFixed(2),
      netPayable: row.netPayable.toFixed(2),
      reviewReason: row.reviewReason,
      renewedAccountNumber: row.renewedAccount?.accountNumber ?? null,
    }));
  });
}
