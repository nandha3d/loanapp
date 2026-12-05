import { Prisma, type NidhiShareApplication } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, postNidhiSandboxEventInTx, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiCount, nidhiEvidenceHash, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { currentNidhiShareTerms, requireNidhiMember } from './members';

type Actor = NidhiPolicyActor;
type Tx = Prisma.TransactionClient;
const applicationSchema = z.object({
  memberId: nidhiReference,
  shareCount: nidhiCount,
  idempotencyKey: nidhiReference,
}).strict();

export function requestNidhiShares(actor: Actor, input: z.input<typeof applicationSchema>) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const { memberId, shareCount, idempotencyKey } = applicationSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const prior = await tx.nidhiShareApplication.findUnique({
      where: { tenantId_appType_branchId_idempotencyKey: { tenantId, appType, branchId, idempotencyKey } },
    });
    if (prior) {
      if (prior.memberProfileId !== memberId || prior.shareCount !== shareCount || prior.makerId !== makerId) {
        throw new Error('NIDHI_SHARE_REQUEST_CONFLICT');
      }
      return prior;
    }
    await requireNidhiMember(tx, actor, memberId);
    const terms = await currentNidhiShareTerms(tx, actor);
    const totalAmount = terms.nominalValue.times(shareCount);
    if (!totalAmount.gt(0) || totalAmount.gte('10000000000000000')) throw new Error('NIDHI_SHARE_AMOUNT_RANGE');
    return tx.nidhiShareApplication.create({ data: {
      tenantId, appType, branchId, memberProfileId: memberId, termsId: terms.id, nominalValue: terms.nominalValue,
      shareCount, totalAmount, idempotencyKey, makerId,
    } });
  });
}

export function shareSubscriptionDraft(application: NidhiShareApplication, businessDate: string) {
  return {
    kind: 'share_subscription' as const, businessDate, subjectRef: application.memberProfileId.toLowerCase(),
    sourceRef: `share-fund-${application.id.toLowerCase()}`, sequence: 1,
    components: { subscription: application.totalAmount.toFixed(2) },
  };
}

export function shareAllotmentDraft(application: NidhiShareApplication, businessDate: string, resolution: string) {
  const resolutionHash = nidhiEvidenceHash.parse(resolution);
  return {
    kind: 'share_allotment' as const, businessDate, subjectRef: application.memberProfileId.toLowerCase(),
    sourceRef: `share-issue-${application.id.toLowerCase()}-${resolutionHash}`, sequence: 1,
    components: { allotment: application.totalAmount.toFixed(2) },
  };
}

function scopedApplication(tx: Tx, { tenantId, appType, branchId }: Actor, id: string) {
  return tx.nidhiShareApplication.findFirstOrThrow({
    where: { tenantId, appType, branchId, id }, include: { allotment: true, subscriptionEvent: { include: { reversal: true } } },
  });
}

export function postNidhiShareSubscription(
  actor: Actor, matrix: NidhiPostingMatrix, id: string, businessDate: string, decisionId: string, settlementLineId: string,
) {
  const { tenantId, appType, branchId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const application = await scopedApplication(tx, actor, id);
    if (!application.subscriptionEventId) {
      await requireNidhiMember(tx, actor, application.memberProfileId);
      const terms = await currentNidhiShareTerms(tx, actor);
      if (terms.id !== application.termsId) throw new Error('NIDHI_SHARE_TERMS_CHANGED');
    }
    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      ...shareSubscriptionDraft(application, businessDate), decisionId, settlementLineId,
    });
    if (application.subscriptionEventId && application.subscriptionEventId !== event.id) throw new Error('NIDHI_SHARE_SUBSCRIPTION_CONFLICT');
    if (!application.subscriptionEventId) {
      await tx.nidhiShareApplication.update({ where: { id, tenantId, appType, branchId }, data: { subscriptionEventId: event.id } });
    }
    return event;
  });
}

export function allotNidhiShares(
  actor: Actor, matrix: NidhiPostingMatrix, id: string, businessDate: string, resolution: string, decisionId: string,
) {
  const { tenantId, appType, branchId } = actor;
  const date = sandboxLedgerBusinessDay(businessDate);
  const resolutionHash = nidhiEvidenceHash.parse(resolution);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const application = await scopedApplication(tx, actor, id);
    if (!application.allotment) {
      await requireNidhiMember(tx, actor, application.memberProfileId);
      if (!application.subscriptionEvent || application.subscriptionEvent.reversal || application.subscriptionEvent.businessDate > date) {
        throw new Error('NIDHI_SHARE_SUBSCRIPTION_REQUIRED');
      }
    }
    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      ...shareAllotmentDraft(application, businessDate, resolutionHash), decisionId,
    });
    if (application.allotment) {
      if (application.allotment.eventId !== event.id) throw new Error('NIDHI_SHARE_ALLOTMENT_CONFLICT');
      return application.allotment;
    }
    // The ledger holds the entity lock until this transaction commits.
    const range = await tx.nidhiShareAllotment.aggregate({ where: { tenantId, appType }, _max: { distinctiveTo: true } });
    const distinctiveFrom = (range._max.distinctiveTo ?? 0) + 1;
    const distinctiveTo = nidhiCount.parse(distinctiveFrom + application.shareCount - 1);
    const row = await tx.nidhiShareAllotment.create({ data: {
      tenantId, appType, branchId, memberProfileId: application.memberProfileId, applicationId: id, eventId: event.id,
      shareCount: application.shareCount, nominalValue: application.nominalValue, paidAmount: application.totalAmount,
      allotmentDate: date, distinctiveFrom, distinctiveTo, certificateNo: String(distinctiveFrom), resolutionHash,
    } });
    await tx.nidhiShareTransaction.create({ data: {
      tenantId, appType, branchId, memberProfileId: row.memberProfileId, txnType: 'allotment', shareCount: row.shareCount,
      amount: row.paidAmount, eventId: event.id,
    } });
    return row;
  });
}
