import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  nidhiPostingIntentRef,
  nidhiReversalIntentRef,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import { planNidhiPosting } from '@/lib/accounting/nidhiPostingPlan';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from './activation';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from './approvalIntent';
import {
  nidhiAccrualCorrectionIntentRef,
  quoteNidhiAccrualCorrection,
} from './deposits/accrualCorrections';
import {
  depositAccountAdmissionIntent,
  fixedDepositFundingDraft,
  scopedDepositAccount,
} from './deposits/accounts';
import {
  depositLimitsIntent,
  depositProductIntent,
  quoteNidhiDepositInTx,
} from './deposits/products';
import { planRecurringReceipt, recurringDraft } from './deposits/recurring';
import {
  nidhiRenewalApprovalIntentRef,
  nidhiSettlementApprovalIntentRef,
  nidhiUnclaimedClaimIntentRef,
} from './deposits/settlement';
import { depositMonths } from './deposits/terms';
import { NIDHI_APP_TYPE } from './edition';
import {
  buildNidhiLoanClosureIntent,
  buildNidhiLoanFundingApprovalIntent,
  buildNidhiLoanFundingDraft,
  buildNidhiLoanSanctionIntent,
} from './lending';
import { deriveLoanRepaymentAllocationInTx, buildNidhiLoanRepaymentLedgerDraft } from './collections';
import {
  currentNidhiShareTerms,
  memberAdmissionIntent,
  requireNidhiMember,
  shareTermsIntent,
} from './membership/members';
import { nomineeRevisionIntent } from './membership/nominees';
import {
  computeNidhiDividendEntitlements,
  dividendTermsIntentRef,
  memberExitIntentRef,
  shareTransferIntentRef,
} from './membership/shareLifecycle';
import { shareAllotmentDraft, shareSubscriptionDraft } from './membership/shares';
import {
  nidhiPayoutBatchIntentRef,
  nidhiPayoutOutcomeIntentRef,
} from './payouts/payoutEngine';
import { readDividendPayoutSnapshot } from './membership/dividendPayouts';
import {
  commandRules,
  existingObligationCommands,
  type NidhiCommand,
  type NidhiPolicyFacts,
} from './policy';
import {
  assertSandboxPolicyAuthority,
  recordSandboxPolicyDecision,
  type NidhiPolicyActor,
} from './policyStore';
import {
  buildNidhiDayCloseApprovalIntent,
  buildNidhiDayReopenApprovalIntent,
  countCashDenominations,
} from './teller';
import { quoteNidhiBankSplit } from './banking/bankSplitSettlement';

const ruleOutcomeSchema = z.enum(['PASS', 'FAIL', 'UNRESOLVED']);
const ruleOutcomesMapSchema = z.record(
  z.string().regex(/^N(?:0[1-9]|1[0-3])$/),
  ruleOutcomeSchema,
);

const targetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('admitMember'), memberId: nidhiReference }).strict(),
  z.object({
    kind: z.literal('verifyNominees'),
    memberProfileId: nidhiReference,
    revision: nidhiReference,
  }).strict(),
  z.object({ kind: z.literal('approveShareTerms'), termsId: nidhiReference }).strict(),
  z.object({
    kind: z.literal('shareSubscription'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
  }).strict(),
  z.object({
    kind: z.literal('shareAllotment'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    resolutionHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    kind: z.literal('transferShares'),
    requestKey: nidhiReference,
    fromMemberId: nidhiReference,
    toMemberId: nidhiReference,
    shares: nidhiCount,
    reason: z.string().trim().min(2).max(255),
  }).strict(),
  z.object({
    kind: z.literal('exitMembership'),
    memberProfileId: nidhiReference,
    requestKey: nidhiReference,
    exitType: z.enum(['VOLUNTARY_EXIT', 'DECEASED_TRANSMISSION']),
    claimantName: z.string().trim().min(2).max(191).optional(),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    kind: z.literal('declareDividend'),
    phase: z.enum(['terms', 'posting']),
    fyCode: z.string().regex(/^FY\d{4}-\d{2}$/),
    resolutionRef: nidhiReference,
    recordDate: z.iso.date(),
    businessDate: z.iso.date(),
    distributableProfit: nidhiMoney,
    dividendRatePct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    statutoryCapPct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    faceValue: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({ kind: z.literal('approveDepositLimits'), limitsId: nidhiReference }).strict(),
  z.object({ kind: z.literal('publishDepositProduct'), versionId: nidhiReference }).strict(),
  z.object({ kind: z.literal('openDeposit'), accountId: nidhiReference }).strict(),
  z.object({ kind: z.literal('fundFixedDeposit'), accountId: nidhiReference }).strict(),
  z.object({
    kind: z.literal('postRdReceipt'),
    accountId: nidhiReference,
    requestKey: nidhiReference,
    valueDate: z.iso.date(),
    amount: nidhiMoney,
  }).strict(),
  z.object({
    kind: z.literal('accrualCorrection'),
    phase: z.enum(['correction', 'receipt', 'reversal', 'adjustment']),
    accountId: nidhiReference,
    requestKey: nidhiReference,
    correctionType: z.enum(['BACKDATED_CONTRIBUTION', 'CONTRIBUTION_REVERSAL', 'REPOST_REVERSED_ACCRUAL']),
    businessDate: z.iso.date(),
    valueDate: z.iso.date(),
    reason: z.string().trim().min(3).max(500),
    amount: nidhiMoney.optional(),
    targetContributionId: nidhiReference.optional(),
  }).strict(),
  z.object({
    kind: z.literal('approveSettlement'),
    settlementId: nidhiReference,
    businessDate: z.iso.date().optional(),
    newProductCode: nidhiReference.optional(),
    tenureMonths: depositMonths.optional(),
    newEvidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
  z.object({
    kind: z.literal('settlementLiability'),
    settlementId: nidhiReference,
    businessDate: z.iso.date(),
    postingKind: z.enum(['matured', 'unclaimed', 'renewal_transfer']),
  }).strict(),
  z.object({
    kind: z.literal('maturityPayout'),
    settlementId: nidhiReference,
    businessDate: z.iso.date(),
    unclaimed: z.boolean().optional(),
    claimantEvidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
  z.object({
    kind: z.literal('unclaimedClaim'),
    settlementId: nidhiReference,
    businessDate: z.iso.date(),
    settlementLineId: nidhiReference,
    claimantEvidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    kind: z.literal('sanctionLoan'),
    loanCode: nidhiReference,
    customerId: nidhiReference,
    collateralClass: z.enum(['GOLD', 'PROPERTY', 'FD_LIEN']),
    collateralId: nidhiReference,
    requestedPrincipal: nidhiMoney,
    tenureMonths: z.number().int().positive().max(120),
    annualRatePct: z.number().nonnegative().max(50),
    startDate: z.iso.date(),
    lendingTermsId: nidhiReference,
    policyVersionId: nidhiReference,
  }).strict(),
  z.object({
    kind: z.literal('fundLoanApproval'),
    loanId: nidhiReference,
    settlementLineId: nidhiReference,
    businessDate: z.iso.date(),
  }).strict(),
  z.object({
    kind: z.literal('fundLoanLedger'),
    loanId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().positive(),
    businessDate: z.iso.date(),
  }).strict(),
  z.object({
    kind: z.literal('settleLoan'),
    loanId: nidhiReference,
    releasedById: nidhiReference,
  }).strict(),
  z.object({
    kind: z.literal('collectionLoanRepayment'),
    loanId: nidhiReference,
    requestKey: nidhiReference,
    sequence: z.number().int().positive(),
    collectionDate: z.iso.date(),
    amount: nidhiMoney,
    principalAmt: nidhiMoney.optional(),
    interestAmt: nidhiMoney.optional(),
    paymentMode: z.enum(['cash', 'verified_upi', 'cheque', 'bank_transfer']).optional(),
  }).strict(),
  z.object({
    kind: z.literal('reverseEvent'),
    originalEventId: z.string().min(1).max(191),
    sourceRef: nidhiReference,
    sequence: z.number().int().positive(),
    businessDate: z.iso.date(),
    settlementLineId: nidhiReference.optional(),
  }).strict(),
  z.object({
    kind: z.literal('chequeClear'),
    chequeId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().positive(),
    businessDate: z.iso.date(),
  }).strict(),
  z.object({
    kind: z.literal('dayClose'),
    businessDate: z.iso.date(),
    counts: z.array(z.object({
      denomination: z.number().int().positive(),
      pieceCount: z.number().int().nonnegative(),
    }).strict()).min(1),
  }).strict(),
  z.object({
    kind: z.literal('dayReopen'),
    businessDate: z.iso.date(),
    reason: z.string().trim().min(1).max(255),
  }).strict(),
  z.object({
    kind: z.literal('approvePayoutBatch'),
    batchId: nidhiReference,
  }).strict(),
  z.object({
    kind: z.literal('confirmPayoutAttempt'),
    attemptId: nidhiReference,
    businessDate: z.iso.date(),
  }).strict(),
  z.object({
    kind: z.literal('recordPayoutOutcome'),
    attemptId: nidhiReference,
    result: z.enum(['UNKNOWN', 'FAILED']),
    observedOn: z.iso.date(),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    kind: z.literal('bankSplitSettle'),
    phase: z.enum(['approval', 'ledger']),
    bankLineId: nidhiReference,
    attemptIds: z.array(nidhiReference).min(2).max(500),
  }).strict(),
]);

export type CustomerDecisionTarget = z.infer<typeof targetSchema>;
export type CustomerDecisionTargetKind = CustomerDecisionTarget['kind'];

const recordDecisionInputSchema = z.object({
  evidenceRef: nidhiReference,
  existingObligation: z.boolean().optional(),
  validHours: z.number().int().min(1).max(72).optional(),
  ruleOutcomes: ruleOutcomesMapSchema,
  target: targetSchema,
}).strict();

const KIND_COMMAND_META: Record<CustomerDecisionTargetKind, {
  command: NidhiCommand;
  rules: readonly string[];
  existingObligationRequired: boolean;
}> = {
  admitMember: { command: 'admitMember', rules: commandRules.admitMember, existingObligationRequired: existingObligationCommands.has('admitMember') },
  verifyNominees: { command: 'verifyNominees', rules: commandRules.verifyNominees, existingObligationRequired: existingObligationCommands.has('verifyNominees') },
  approveShareTerms: { command: 'approveShareTerms', rules: commandRules.approveShareTerms, existingObligationRequired: existingObligationCommands.has('approveShareTerms') },
  shareSubscription: { command: 'allotShares', rules: commandRules.allotShares, existingObligationRequired: existingObligationCommands.has('allotShares') },
  shareAllotment: { command: 'allotShares', rules: commandRules.allotShares, existingObligationRequired: existingObligationCommands.has('allotShares') },
  transferShares: { command: 'transferShares', rules: commandRules.transferShares, existingObligationRequired: existingObligationCommands.has('transferShares') },
  exitMembership: { command: 'exitMembership', rules: commandRules.exitMembership, existingObligationRequired: existingObligationCommands.has('exitMembership') },
  declareDividend: { command: 'payDividend', rules: commandRules.payDividend, existingObligationRequired: existingObligationCommands.has('payDividend') },
  approveDepositLimits: { command: 'approveDepositLimits', rules: commandRules.approveDepositLimits, existingObligationRequired: existingObligationCommands.has('approveDepositLimits') },
  publishDepositProduct: { command: 'publishDepositProduct', rules: commandRules.publishDepositProduct, existingObligationRequired: existingObligationCommands.has('publishDepositProduct') },
  openDeposit: { command: 'openDeposit', rules: commandRules.openDeposit, existingObligationRequired: existingObligationCommands.has('openDeposit') },
  fundFixedDeposit: { command: 'openDeposit', rules: commandRules.openDeposit, existingObligationRequired: existingObligationCommands.has('openDeposit') },
  postRdReceipt: { command: 'acceptDeposit', rules: commandRules.acceptDeposit, existingObligationRequired: existingObligationCommands.has('acceptDeposit') },
  accrualCorrection: { command: 'correctFinancialEvent', rules: commandRules.correctFinancialEvent, existingObligationRequired: existingObligationCommands.has('correctFinancialEvent') },
  approveSettlement: { command: 'closeDeposit', rules: commandRules.closeDeposit, existingObligationRequired: existingObligationCommands.has('closeDeposit') },
  settlementLiability: { command: 'closeDeposit', rules: commandRules.closeDeposit, existingObligationRequired: existingObligationCommands.has('closeDeposit') },
  maturityPayout: { command: 'closeDeposit', rules: commandRules.closeDeposit, existingObligationRequired: existingObligationCommands.has('closeDeposit') },
  unclaimedClaim: { command: 'closeDeposit', rules: commandRules.closeDeposit, existingObligationRequired: existingObligationCommands.has('closeDeposit') },
  sanctionLoan: { command: 'sanctionSecuredLoan', rules: commandRules.sanctionSecuredLoan, existingObligationRequired: existingObligationCommands.has('sanctionSecuredLoan') },
  fundLoanApproval: { command: 'fundSecuredLoan', rules: commandRules.fundSecuredLoan, existingObligationRequired: existingObligationCommands.has('fundSecuredLoan') },
  fundLoanLedger: { command: 'fundSecuredLoan', rules: commandRules.fundSecuredLoan, existingObligationRequired: existingObligationCommands.has('fundSecuredLoan') },
  settleLoan: { command: 'recoverLoan', rules: commandRules.recoverLoan, existingObligationRequired: existingObligationCommands.has('recoverLoan') },
  collectionLoanRepayment: { command: 'repayLoan', rules: commandRules.repayLoan, existingObligationRequired: existingObligationCommands.has('repayLoan') },
  reverseEvent: { command: 'correctFinancialEvent', rules: commandRules.correctFinancialEvent, existingObligationRequired: existingObligationCommands.has('correctFinancialEvent') },
  chequeClear: { command: 'repayLoan', rules: commandRules.repayLoan, existingObligationRequired: existingObligationCommands.has('repayLoan') },
  dayClose: { command: 'transferBranchCash', rules: commandRules.transferBranchCash, existingObligationRequired: existingObligationCommands.has('transferBranchCash') },
  dayReopen: { command: 'transferBranchCash', rules: commandRules.transferBranchCash, existingObligationRequired: existingObligationCommands.has('transferBranchCash') },
  approvePayoutBatch: { command: 'payInterest', rules: commandRules.payInterest, existingObligationRequired: existingObligationCommands.has('payInterest') },
  confirmPayoutAttempt: { command: 'payInterest', rules: commandRules.payInterest, existingObligationRequired: existingObligationCommands.has('payInterest') },
  recordPayoutOutcome: { command: 'payInterest', rules: commandRules.payInterest, existingObligationRequired: existingObligationCommands.has('payInterest') },
  bankSplitSettle: { command: 'payInterest', rules: commandRules.payInterest, existingObligationRequired: existingObligationCommands.has('payInterest') },
};

export const CUSTOMER_POLICY_TARGET_RULES = KIND_COMMAND_META;

async function resolveIntentForTarget(
  actor: NidhiPolicyActor,
  target: CustomerDecisionTarget,
): Promise<{ command: NidhiCommand; subjectRef: string; decisionRef: string }> {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const { matrix } = buildSandboxLedgerMatrixSummary();

  switch (target.kind) {
    case 'admitMember': {
      return prisma.$transaction(async (tx) => {
        const member = await tx.nidhiMemberProfile.findFirstOrThrow({
          where: { id: target.memberId, ...scope },
        });
        const terms = await currentNidhiShareTerms(tx, actor);
        return {
          command: 'admitMember',
          subjectRef: member.id,
          decisionRef: memberAdmissionIntent(actor, member, terms),
        };
      });
    }
    case 'verifyNominees': {
      return prisma.$transaction(async (tx) => {
        await requireNidhiMember(tx, actor, target.memberProfileId);
        const rows = await tx.nidhiMemberNominee.findMany({
          where: { ...scope, memberProfileId: target.memberProfileId, revision: target.revision },
          orderBy: { nomineeNumber: 'asc' },
        });
        if (!rows.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
        return {
          command: 'verifyNominees',
          subjectRef: target.memberProfileId,
          decisionRef: nomineeRevisionIntent(actor, target.memberProfileId, rows),
        };
      });
    }
    case 'approveShareTerms': {
      const terms = await prisma.nidhiShareTerms.findFirstOrThrow({
        where: { id: target.termsId, ...scope },
      });
      return {
        command: 'approveShareTerms',
        subjectRef: terms.id,
        decisionRef: shareTermsIntent(actor, terms),
      };
    }
    case 'shareSubscription': {
      const application = await prisma.nidhiShareApplication.findFirstOrThrow({
        where: { id: target.applicationId, ...scope },
      });
      const draft = shareSubscriptionDraft(application, target.businessDate);
      return {
        command: planNidhiPosting(draft.kind, draft.components).command,
        subjectRef: draft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'shareAllotment': {
      const application = await prisma.nidhiShareApplication.findFirstOrThrow({
        where: { id: target.applicationId, ...scope },
      });
      const draft = shareAllotmentDraft(application, target.businessDate, target.resolutionHash);
      return {
        command: planNidhiPosting(draft.kind, draft.components).command,
        subjectRef: draft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'transferShares': {
      return {
        command: 'transferShares',
        subjectRef: target.fromMemberId,
        decisionRef: shareTransferIntentRef(actor, target),
      };
    }
    case 'exitMembership': {
      return {
        command: 'exitMembership',
        subjectRef: target.memberProfileId,
        decisionRef: memberExitIntentRef(actor, target),
      };
    }
    case 'declareDividend': {
      const termsInput = {
        fyCode: target.fyCode,
        resolutionRef: target.resolutionRef,
        recordDate: target.recordDate,
        businessDate: target.businessDate,
        distributableProfit: target.distributableProfit,
        dividendRatePct: target.dividendRatePct,
        statutoryCapPct: target.statutoryCapPct,
        faceValue: target.faceValue,
        evidenceHash: target.evidenceHash,
      };
      const entitlements = await prisma.$transaction((tx) =>
        computeNidhiDividendEntitlements(tx, actor, termsInput),
      );
      if (target.phase === 'terms') {
        return {
          command: 'payDividend',
          subjectRef: target.resolutionRef,
          decisionRef: dividendTermsIntentRef(actor, termsInput, entitlements),
        };
      }
      const draft = {
        kind: 'dividend_declared' as const,
        subjectRef: target.resolutionRef,
        sourceRef: `div-decl-${target.fyCode.toLowerCase()}-${target.resolutionRef}`.slice(0, 128),
        sequence: 1,
        businessDate: target.businessDate,
        components: { gross: entitlements.totalGross },
      };
      return {
        command: 'payDividend',
        subjectRef: target.resolutionRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'approveDepositLimits': {
      const limits = await prisma.nidhiDepositLimits.findFirstOrThrow({
        where: { id: target.limitsId, ...scope },
      });
      return {
        command: 'approveDepositLimits',
        subjectRef: limits.id,
        decisionRef: depositLimitsIntent(actor, limits),
      };
    }
    case 'publishDepositProduct': {
      const version = await prisma.nidhiDepositProductVersion.findFirstOrThrow({
        where: { id: target.versionId, ...scope },
        include: { product: true },
      });
      return {
        command: 'publishDepositProduct',
        subjectRef: version.id,
        decisionRef: depositProductIntent(actor, version, version.product.code, version.product.kind),
      };
    }
    case 'openDeposit': {
      const account = await prisma.$transaction((tx) => scopedDepositAccount(tx, actor, target.accountId));
      return {
        command: 'openDeposit',
        subjectRef: account.id,
        decisionRef: depositAccountAdmissionIntent(actor, account),
      };
    }
    case 'fundFixedDeposit': {
      const account = await prisma.$transaction((tx) => scopedDepositAccount(tx, actor, target.accountId));
      const draft = fixedDepositFundingDraft(account);
      return {
        command: planNidhiPosting(draft.kind, draft.components).command,
        subjectRef: draft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'postRdReceipt': {
      const plan = await prisma.$transaction((tx) =>
        planRecurringReceipt(tx, actor, {
          accountId: target.accountId,
          requestKey: target.requestKey,
          valueDate: target.valueDate,
          amount: target.amount,
          mode: 'BRANCH_CASH',
        }),
      );
      return {
        command: planNidhiPosting(plan.draft.kind, plan.draft.components).command,
        subjectRef: plan.draft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, plan.draft),
      };
    }
    case 'accrualCorrection': {
      const quote = await quoteNidhiAccrualCorrection(actor, {
        accountId: target.accountId,
        requestKey: target.requestKey,
        correctionType: target.correctionType,
        businessDate: target.businessDate,
        valueDate: target.valueDate,
        reason: target.reason,
        amount: target.amount,
        mode: target.correctionType === 'BACKDATED_CONTRIBUTION' ? 'BRANCH_CASH' : undefined,
        targetContributionId: target.targetContributionId,
      });
      if (target.phase === 'correction') {
        return {
          command: 'correctFinancialEvent',
          subjectRef: quote.accountId,
          decisionRef: nidhiAccrualCorrectionIntentRef(actor, quote),
        };
      }
      if (target.phase === 'receipt') {
        if (!quote.receiptDraft) throw new Error('NIDHI_ACCRUAL_CORRECTION_INPUT_INVALID');
        return {
          command: planNidhiPosting(quote.receiptDraft.kind, quote.receiptDraft.components).command,
          subjectRef: quote.receiptDraft.subjectRef,
          decisionRef: nidhiPostingIntentRef(actor, matrix, quote.receiptDraft),
        };
      }
      if (target.phase === 'reversal') {
        if (!quote.reversalDraft) throw new Error('NIDHI_ACCRUAL_CORRECTION_INPUT_INVALID');
        return {
          command: 'correctFinancialEvent',
          subjectRef: quote.accountId,
          decisionRef: nidhiReversalIntentRef(actor, quote.reversalDraft),
        };
      }
      if (!quote.adjustmentDraft) throw new Error('NIDHI_ACCRUAL_CORRECTION_NO_DELTA');
      return {
        command: planNidhiPosting(quote.adjustmentDraft.kind, quote.adjustmentDraft.components).command,
        subjectRef: quote.adjustmentDraft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, quote.adjustmentDraft),
      };
    }
    case 'approveSettlement': {
      const settlement = await prisma.nidhiDepositSettlement.findFirstOrThrow({
        where: { id: target.settlementId, ...scope },
      });
      if (settlement.settlementType === 'RENEWAL') {
        if (!target.newProductCode || !target.tenureMonths || !target.newEvidenceHash) {
          throw new Error('NIDHI_SETTLEMENT_RENEWAL_INPUT_REQUIRED');
        }
        const bDate = target.businessDate ?? settlement.businessDate.toISOString().slice(0, 10);
        const quoted = await prisma.$transaction((tx) =>
          quoteNidhiDepositInTx(tx, actor, target.newProductCode!, {
            openedOn: bDate,
            tenureMonths: target.tenureMonths!,
            amount: settlement.netPayable.toFixed(2),
          }),
        );
        return {
          command: 'renewDeposit',
          subjectRef: settlement.accountId,
          decisionRef: nidhiRenewalApprovalIntentRef(
            actor,
            settlement,
            {
              businessDate: bDate,
              newProductCode: target.newProductCode,
              tenureMonths: target.tenureMonths,
              newEvidenceHash: target.newEvidenceHash,
            },
            quoted.versionId,
          ),
        };
      }
      return {
        command: 'closeDeposit',
        subjectRef: settlement.accountId,
        decisionRef: nidhiSettlementApprovalIntentRef(actor, settlement),
      };
    }
    case 'settlementLiability': {
      const settlement = await prisma.nidhiDepositSettlement.findFirstOrThrow({
        where: { id: target.settlementId, ...scope },
        include: { account: { select: { kind: true } } },
      });
      if (target.postingKind === 'unclaimed') {
        const draft = {
          kind: 'maturity_unclaimed' as const,
          subjectRef: settlement.accountId,
          sourceRef: `settle-unclaimed-${settlement.id}`.slice(0, 128),
          sequence: 1,
          businessDate: target.businessDate,
          components: { amount: settlement.netPayable.toFixed(2) },
        };
        return {
          command: 'closeDeposit',
          subjectRef: settlement.accountId,
          decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
        };
      }
      if (target.postingKind === 'renewal_transfer') {
        const draft = {
          kind: 'deposit_renewal_transfer' as const,
          subjectRef: settlement.accountId,
          sourceRef: `renew-xfer-${settlement.id}`.slice(0, 128),
          sequence: 1,
          businessDate: target.businessDate,
          components: { principal: settlement.netPayable.toFixed(2) },
        };
        return {
          command: 'renewDeposit',
          subjectRef: settlement.accountId,
          decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
        };
      }
      const maturedKind = settlement.account.kind === 'FD' ? ('fd_matured' as const) : ('rd_matured' as const);
      const unpaidInterest = settlement.grossEarnedInterest.minus(settlement.interestAlreadyPaid);
      const netPrincipal = settlement.settlementType === 'RENEWAL'
        ? settlement.fundedPrincipal
        : settlement.fundedPrincipal.minus(settlement.excessInterestRecovery);
      const components: Record<string, string> = { principal: netPrincipal.toFixed(2) };
      if (unpaidInterest.gt(0)) components.interest = unpaidInterest.toFixed(2);
      const sourceRef = settlement.settlementType === 'RENEWAL'
        ? `renew-liab-${settlement.id}`.slice(0, 128)
        : `settle-liab-${settlement.id}`.slice(0, 128);
      const draft = {
        kind: maturedKind,
        subjectRef: settlement.accountId,
        sourceRef,
        sequence: 1,
        businessDate: target.businessDate,
        components,
      };
      return {
        command: 'closeDeposit',
        subjectRef: settlement.accountId,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'maturityPayout': {
      const settlement = await prisma.nidhiDepositSettlement.findFirstOrThrow({
        where: { id: target.settlementId, ...scope },
      });
      const unclaimed = Boolean(target.unclaimed);
      if (unclaimed && !target.claimantEvidenceHash) {
        throw new Error('NIDHI_CLAIMANT_EVIDENCE_REQUIRED');
      }
      const kind = unclaimed ? ('unclaimed_maturity_paid' as const) : ('maturity_paid' as const);
      const sourceRef = unclaimed
        ? `settle-claim-${createHash('sha256').update(JSON.stringify([settlement.id, nidhiEvidenceHash.parse(target.claimantEvidenceHash)])).digest('hex')}`
        : `settle-pay-${settlement.id}`;
      const draft = {
        kind,
        subjectRef: settlement.accountId,
        sourceRef: sourceRef.slice(0, 128),
        sequence: 1,
        businessDate: target.businessDate,
        components: { amount: settlement.netPayable.toFixed(2) },
      };
      return {
        command: 'closeDeposit',
        subjectRef: settlement.accountId,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'unclaimedClaim': {
      const settlement = await prisma.nidhiDepositSettlement.findFirstOrThrow({
        where: { id: target.settlementId, ...scope },
        include: { account: { include: { memberProfile: { select: { customerId: true } } } } },
      });
      return {
        command: 'closeDeposit',
        subjectRef: settlement.accountId,
        decisionRef: nidhiUnclaimedClaimIntentRef(
          actor,
          settlement.accountId,
          settlement.account.memberProfile.customerId,
          settlement.netPayable.toFixed(2),
          target,
        ),
      };
    }
    case 'sanctionLoan': {
      return {
        command: 'sanctionSecuredLoan',
        subjectRef: target.loanCode,
        decisionRef: buildNidhiLoanSanctionIntent(actor, {
          ...target,
          startDate: new Date(`${target.startDate}T00:00:00.000Z`),
        }),
      };
    }
    case 'fundLoanApproval': {
      const [loan, secured] = await Promise.all([
        prisma.loan.findFirstOrThrow({ where: { id: target.loanId, ...scope, deletedAt: null } }),
        prisma.nidhiSecuredLoan.findFirstOrThrow({ where: { loanId: target.loanId, ...scope } }),
      ]);
      return {
        command: 'fundSecuredLoan',
        subjectRef: loan.id,
        decisionRef: buildNidhiLoanFundingApprovalIntent(actor, {
          loanId: loan.id,
          loanCode: loan.loanCode,
          principal: loan.principal.toFixed(2),
          collateralClass: secured.collateralClass,
          collateralId: secured.collateralId,
          sanctionDecisionId: secured.sanctionDecisionId,
          settlementLineId: target.settlementLineId,
          businessDate: target.businessDate,
        }),
      };
    }
    case 'fundLoanLedger': {
      const loan = await prisma.loan.findFirstOrThrow({
        where: { id: target.loanId, ...scope, deletedAt: null },
      });
      const built = buildNidhiLoanFundingDraft(actor, matrix, {
        sourceRef: target.sourceRef,
        sequence: target.sequence,
        businessDate: target.businessDate,
        loanId: loan.id,
        principal: loan.principal.toFixed(2),
      });
      return {
        command: 'fundSecuredLoan',
        subjectRef: loan.id,
        decisionRef: built.intentReference,
      };
    }
    case 'settleLoan': {
      const [loan, secured] = await Promise.all([
        prisma.loan.findFirstOrThrow({ where: { id: target.loanId, ...scope, deletedAt: null } }),
        prisma.nidhiSecuredLoan.findFirstOrThrow({ where: { loanId: target.loanId, ...scope } }),
      ]);
      if (!secured.fundingEventId) throw new Error('NIDHI_COLLATERAL_RELEASE_STATE_INVALID');
      return {
        command: 'recoverLoan',
        subjectRef: loan.id,
        decisionRef: buildNidhiLoanClosureIntent(actor, {
          loanId: loan.id,
          loanCode: loan.loanCode,
          collateralClass: secured.collateralClass,
          collateralId: secured.collateralId,
          fundingEventId: secured.fundingEventId,
          releasedById: target.releasedById,
        }),
      };
    }
    case 'collectionLoanRepayment': {
      const derived = await prisma.$transaction(async (tx) => {
        if (target.principalAmt !== undefined || target.interestAmt !== undefined) {
          return {
            principalAmt: target.principalAmt ?? target.amount,
            interestAmt: target.interestAmt ?? '0.00',
          };
        }
        return deriveLoanRepaymentAllocationInTx(tx, scope, target.loanId, target.amount);
      });
      const built = buildNidhiLoanRepaymentLedgerDraft(actor, matrix, {
        sourceRef: target.requestKey,
        sequence: target.sequence,
        businessDate: target.collectionDate,
        loanId: target.loanId,
        principal: derived.principalAmt,
        interest: derived.interestAmt,
      });
      return {
        command: 'repayLoan',
        subjectRef: target.loanId,
        decisionRef: built.intentReference,
      };
    }
    case 'reverseEvent': {
      const original = await prisma.nidhiFinancialEvent.findFirstOrThrow({
        where: { id: target.originalEventId, ...scope },
        select: { id: true, subjectRef: true },
      });
      return {
        command: 'correctFinancialEvent',
        subjectRef: original.subjectRef,
        decisionRef: nidhiReversalIntentRef(actor, {
          sourceRef: target.sourceRef,
          sequence: target.sequence,
          businessDate: target.businessDate,
          originalId: original.id,
          settlementLineId: target.settlementLineId,
        }),
      };
    }
    case 'chequeClear': {
      const cheque = await prisma.nidhiChequeInstrument.findFirstOrThrow({
        where: { id: target.chequeId, ...scope },
      });
      const built = buildNidhiLoanRepaymentLedgerDraft(actor, matrix, {
        sourceRef: target.sourceRef,
        sequence: target.sequence,
        businessDate: target.businessDate,
        loanId: cheque.targetId,
        principal: cheque.principalAmt.toFixed(2),
        interest: cheque.interestAmt.toFixed(2),
      });
      return {
        command: 'repayLoan',
        subjectRef: cheque.targetId,
        decisionRef: built.intentReference,
      };
    }
    case 'dayClose': {
      const day = sandboxLedgerBusinessDay(target.businessDate);
      const session = await prisma.nidhiTellerSession.findUniqueOrThrow({
        where: {
          tenantId_appType_branchId_businessDate: { ...scope, businessDate: day },
        },
        select: { id: true, openingBalance: true },
      });
      const movements = await prisma.nidhiTellerMovement.findMany({
        where: { ...scope, tellerSessionId: session.id },
        select: { direction: true, amount: true },
      });
      let collected = new Prisma.Decimal(0);
      let disbursed = new Prisma.Decimal(0);
      let receiptCount = 0;
      for (const m of movements) {
        if (m.direction === 'IN') {
          collected = collected.plus(m.amount);
          receiptCount += 1;
        } else {
          disbursed = disbursed.plus(m.amount);
        }
      }
      const expected = new Prisma.Decimal(session.openingBalance).plus(collected).minus(disbursed);
      const counted = countCashDenominations(target.counts);
      return {
        command: 'transferBranchCash',
        subjectRef: session.id,
        decisionRef: buildNidhiDayCloseApprovalIntent(actor, {
          sessionId: session.id,
          businessDate: target.businessDate,
          openingCash: session.openingBalance.toFixed(2),
          collectedCash: collected.toFixed(2),
          disbursedCash: disbursed.toFixed(2),
          expectedClosing: expected.toFixed(2),
          countedClosing: counted.totalAmount,
          receiptCount,
        }),
      };
    }
    case 'dayReopen': {
      const day = sandboxLedgerBusinessDay(target.businessDate);
      const session = await prisma.nidhiTellerSession.findUniqueOrThrow({
        where: {
          tenantId_appType_branchId_businessDate: { ...scope, businessDate: day },
        },
        select: { id: true },
      });
      return {
        command: 'transferBranchCash',
        subjectRef: session.id,
        decisionRef: buildNidhiDayReopenApprovalIntent(actor, {
          sessionId: session.id,
          businessDate: target.businessDate,
          reason: target.reason,
        }),
      };
    }
    case 'approvePayoutBatch': {
      const batch = await prisma.nidhiPayoutBatch.findFirstOrThrow({
        where: { id: target.batchId, ...scope },
      });
      return {
        command: batch.payoutType === 'DIVIDEND' ? 'payDividend' : 'payInterest',
        subjectRef: batch.id,
        decisionRef: nidhiPayoutBatchIntentRef(actor, batch),
      };
    }
    case 'confirmPayoutAttempt': {
      const attempt = await prisma.nidhiPayoutAttempt.findFirstOrThrow({
        where: { id: target.attemptId, ...scope },
        include: { obligation: true, batch: true },
      });
      const dividend = attempt.obligation.sourceType === 'DIVIDEND';
      const components: Record<string, string> = { net: attempt.netAmount.toFixed(2) };
      if (attempt.taxAmount.gt(0)) components.withholding = attempt.taxAmount.toFixed(2);
      const subjectRef = dividend
        ? readDividendPayoutSnapshot(attempt.obligation.beneficiarySnapshot).declarationId
        : attempt.obligation.accountId ?? attempt.obligation.sourceId;
      const draft = {
        kind: dividend ? ('dividend_paid' as const) : ('interest_paid' as const),
        subjectRef,
        sourceRef: `payout-att-${attempt.id}`.slice(0, 128),
        sequence: attempt.attemptNo,
        businessDate: target.businessDate,
        components,
      };
      return {
        command: dividend ? 'payDividend' : 'payInterest',
        subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, draft),
      };
    }
    case 'recordPayoutOutcome': {
      const attempt = await prisma.nidhiPayoutAttempt.findFirstOrThrow({
        where: { id: target.attemptId, ...scope },
        include: { batch: true },
      });
      return {
        command: attempt.batch.payoutType === 'DIVIDEND' ? 'payDividend' : 'payInterest',
        subjectRef: attempt.id,
        decisionRef: nidhiPayoutOutcomeIntentRef(
          actor,
          {
            attemptId: attempt.id,
            result: target.result,
            observedOn: target.observedOn,
            evidenceHash: target.evidenceHash,
          },
          attempt.batch.payoutType,
        ),
      };
    }
    case 'bankSplitSettle': {
      const quoted = await quoteNidhiBankSplit(actor, {
        bankLineId: target.bankLineId,
        attemptIds: target.attemptIds,
      });
      if (target.phase === 'approval') {
        return {
          command: 'payInterest',
          subjectRef: quoted.draft.subjectRef,
          decisionRef: quoted.intentRef,
        };
      }
      return {
        command: 'payInterest',
        subjectRef: quoted.draft.subjectRef,
        decisionRef: nidhiPostingIntentRef(actor, matrix, quoted.draft),
      };
    }
  }
}

export async function recordCustomerPolicyDecision(
  actor: NidhiPolicyActor,
  rawInput: unknown,
) {
  const input = recordDecisionInputSchema.parse(rawInput);
  await prisma.$transaction((tx) => assertSandboxPolicyAuthority(tx, actor, 'make'));

  const { command, subjectRef, decisionRef } = await resolveIntentForTarget(actor, input.target);
  const now = new Date();
  const policyVersion = await prisma.nidhiPolicyVersion.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      approval: { is: { approvedAt: { lte: now } } },
      appliesFrom: { lte: now },
      appliesUntil: { gt: now },
    },
    orderBy: [{ appliesFrom: 'desc' }, { id: 'desc' }],
    select: { id: true },
  });
  if (!policyVersion) throw new Error('NIDHI_POLICY_VERSION_REQUIRED');

  const requiredRules = commandRules[command];
  const submittedRules: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'> = {};
  for (const rule of requiredRules) {
    const val = input.ruleOutcomes[rule];
    if (!val) throw new Error(`NIDHI_POLICY_RULE_OUTCOME_REQUIRED:${rule}`);
    submittedRules[rule] = val;
  }

  const validUntil = new Date(now.getTime() + (input.validHours ?? 24) * 3_600_000);
  const facts: NidhiPolicyFacts = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
    subjectId: subjectRef,
    ref: input.evidenceRef,
    command,
    policyVersionId: policyVersion.id,
    observedAt: now,
    validUntil,
    existingObligation: input.existingObligation === true,
    rules: submittedRules as NidhiPolicyFacts['rules'],
  };

  const saved = await recordSandboxPolicyDecision(actor, {
    decisionRef,
    subjectRef,
    command,
    facts,
  });
  const evaluation = (saved.evaluation ?? {}) as {
    status?: string;
    reason?: string;
    rules?: string[];
    factsRef?: string;
  };

  return {
    id: saved.id,
    decisionRef: saved.decisionRef,
    command: saved.command,
    subjectRef: saved.subjectRef,
    evaluationStatus: evaluation.status ?? 'REVIEW_REQUIRED',
    reason: evaluation.reason ?? null,
    rules: evaluation.rules ?? [],
    factsRef: evaluation.factsRef ?? input.evidenceRef,
    evaluatedAt: saved.evaluatedAt.toISOString(),
  };
}

export async function listCustomerPolicyDecisions(
  actor: Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'>,
  commands?: NidhiCommand[],
) {
  const rows = await prisma.nidhiPolicyDecision.findMany({
    where: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      ...(commands && commands.length > 0 ? { command: { in: commands } } : {}),
    },
    orderBy: [{ evaluatedAt: 'desc' }, { id: 'desc' }],
    take: 60,
    select: {
      id: true,
      decisionRef: true,
      command: true,
      subjectRef: true,
      evaluatedAt: true,
      evaluation: true,
      financialEvent: { select: { id: true } },
    },
  });

  return rows.map((row) => {
    const evalObj = (row.evaluation ?? {}) as {
      status?: string;
      reason?: string;
      factsRef?: string | null;
    };
    return {
      id: row.id,
      decisionRef: row.decisionRef,
      command: row.command,
      subjectRef: row.subjectRef,
      status: evalObj.status ?? 'UNKNOWN',
      reason: evalObj.reason ?? null,
      factsRef: evalObj.factsRef ?? null,
      consumed: Boolean(row.financialEvent),
      evaluatedAt: row.evaluatedAt.toISOString(),
    };
  });
}

export async function listAvailableBankStatementLines(
  actor: Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'>,
) {
  const lines = await prisma.bankStatementLine.findMany({
    where: {
      status: 'unmatched',
      matchedJournalLineId: null,
      nidhiEvent: { is: null },
      statement: {
        bankAccount: {
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: actor.branchId,
          isActive: true,
        },
      },
    },
    orderBy: [{ postingDate: 'desc' }, { id: 'desc' }],
    take: 50,
    select: {
      id: true,
      postingDate: true,
      reference: true,
      description: true,
      debit: true,
      credit: true,
      statement: {
        select: {
          bankAccount: { select: { bankName: true, accountNo: true } },
        },
      },
    },
  });

  return lines.map((line) => {
    const acct = line.statement.bankAccount.accountNo;
    const maskedAcct = acct.length > 4 ? `****${acct.slice(-4)}` : acct;
    return {
      id: line.id,
      postingDate: line.postingDate.toISOString().slice(0, 10),
      reference: line.reference ?? '',
      description: line.description ?? '',
      direction: line.credit.gt(0) ? ('CREDIT' as const) : ('DEBIT' as const),
      amount: line.credit.gt(0) ? line.credit.toFixed(2) : line.debit.toFixed(2),
      bankLabel: `${line.statement.bankAccount.bankName} ${maskedAcct}`.trim(),
    };
  });
}
