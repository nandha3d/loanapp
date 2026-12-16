import { requireCurrentOnboardingKyc } from './onboardingPolicy';
import { Prisma, type NidhiShareApplication } from '@prisma/client';
import { z } from 'zod';
import {
  lockSandboxLedger,
  postNidhiSandboxEventInTx,
  reverseNidhiSandboxEventInTx,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiCount, nidhiEvidenceHash, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { currentNidhiShareTerms, nidhiMemberShareCount, requireNidhiMember, requireNidhiMemberForSharePurchase } from './members';
import {
  authorizedCapitalCeilingSchema,
  evaluateAuthorizedCapitalCeiling,
  type AuthorizedCapitalCeilingInput,
} from './shareClaimsRules';

type Actor = NidhiPolicyActor;
type Tx = Prisma.TransactionClient;
const applicationSchema = z.object({
  memberId: nidhiReference,
  shareCount: nidhiCount,
  idempotencyKey: nidhiReference,
}).strict();

const AUTHORIZED_CAPITAL_ENTITY = 'nidhi_authorized_capital';

export async function getEffectiveAuthorizedSharesInTx(tx: Tx, actor: Actor) {
  const row = await tx.accountingApproval.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      entityType: AUTHORIZED_CAPITAL_ENTITY,
      status: 'approved',
    },
    orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
  });
  if (!row?.reviewNote) return null;
  try {
    const parsed = authorizedCapitalCeilingSchema.parse(JSON.parse(row.reviewNote));
    return {
      approvalId: row.id,
      approvedAt: row.reviewedAt?.toISOString() ?? row.createdAt.toISOString(),
      ...parsed,
    };
  } catch {
    return null;
  }
}

export function proposeAuthorizedCapitalCeiling(
  actor: Actor,
  input: z.input<typeof authorizedCapitalCeilingSchema>,
) {
  const parsed = authorizedCapitalCeilingSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: AUTHORIZED_CAPITAL_ENTITY,
        entityId: actor.tenantId,
        amount: new Prisma.Decimal(parsed.authorizedShares),
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: JSON.stringify(parsed),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_authorized_capital_proposed',
        entityType: AUTHORIZED_CAPITAL_ENTITY,
        entityId: approval.id,
        newValue: JSON.stringify(parsed),
      },
    });
    return { approvalId: approval.id, status: approval.status, ...parsed };
  });
}

export function approveAuthorizedCapitalCeiling(actor: Actor, approvalId: string) {
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: AUTHORIZED_CAPITAL_ENTITY,
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }
    if (req.status !== 'pending') {
      throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');
    }
    const parsed = authorizedCapitalCeilingSchema.parse(JSON.parse(req.reviewNote ?? '{}'));
    const [issuedAgg, reservedApps] = await Promise.all([
      tx.nidhiShareAllotment.aggregate({
        where: { tenantId: actor.tenantId, appType: actor.appType, event: { reversal: { is: null } } },
        _sum: { shareCount: true },
      }),
      tx.nidhiShareApplication.aggregate({
        where: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          allotment: { is: null },
          subscriptionEventId: { not: null },
        },
        _sum: { shareCount: true },
      }),
    ]);
    const committedShares = (issuedAgg._sum.shareCount ?? 0) + (reservedApps._sum.shareCount ?? 0);
    if (parsed.authorizedShares < committedShares) {
      throw new Error('NIDHI_AUTHORIZED_CAPITAL_BELOW_ISSUED');
    }
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: {
        status: 'approved',
        approvedById: actor.userId,
        reviewedAt: new Date(),
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_authorized_capital_approved',
        entityType: AUTHORIZED_CAPITAL_ENTITY,
        entityId: req.id,
        newValue: JSON.stringify(parsed as AuthorizedCapitalCeilingInput),
      },
    });
    return { approvalId: req.id, status: 'approved' as const, ...parsed };
  });
}

async function assertWithinAuthorizedCapitalInTx(tx: Tx, actor: Actor, requestedShares: number) {
  const ceiling = await getEffectiveAuthorizedSharesInTx(tx, actor);
  if (!ceiling) return;
  const issued = await tx.nidhiShareAllotment.aggregate({
    where: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      event: { reversal: { is: null } },
    },
    _sum: { shareCount: true },
  });
  const check = evaluateAuthorizedCapitalCeiling(
    issued._sum.shareCount ?? 0,
    requestedShares,
    ceiling.authorizedShares,
  );
  if (!check.allowed) {
    throw new Error('NIDHI_AUTHORIZED_CAPITAL_EXCEEDED');
  }
}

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
    const member = await requireNidhiMemberForSharePurchase(tx, actor, memberId);
    await requireCurrentOnboardingKyc(tx, actor, member.customerId);
    const terms = await currentNidhiShareTerms(tx, actor);
    await assertWithinAuthorizedCapitalInTx(tx, actor, shareCount);
    const totalAmount = terms.nominalValue.times(shareCount);
    if (!totalAmount.gt(0) || totalAmount.gte('10000000000000000')) throw new Error('NIDHI_SHARE_AMOUNT_RANGE');
    return tx.nidhiShareApplication.create({ data: {
      tenantId, appType, branchId, memberProfileId: memberId, termsId: terms.id, nominalValue: terms.nominalValue,
      shareCount, totalAmount, idempotencyKey, makerId,
    } });
  });
}

export function shareSubscriptionReference(applicationId: string) {
  return 'share-fund-' + applicationId.toLowerCase();
}

export function shareSubscriptionDraft(application: NidhiShareApplication, businessDate: string) {
  return {
    kind: 'share_subscription' as const, businessDate, subjectRef: application.memberProfileId.toLowerCase(),
    sourceRef: shareSubscriptionReference(application.id), sequence: 1,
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
    where: { tenantId, appType, branchId, id },
    include: {
      allotment: { include: { event: { select: { reversal: { select: { id: true } } } } } },
      subscriptionEvent: { include: { reversal: true } },
    },
  });
}

async function assertApplicationNotCancelledInTx(tx: Tx, tenantId: string, applicationId: string) {
  const cancelled = await tx.auditLog.findFirst({
    where: {
      tenantId,
      entityType: 'nidhi_share_application',
      entityId: applicationId,
      action: { in: ['nidhi_share_application_cancelled', 'nidhi_share_application_refunded'] },
    },
    select: { id: true },
  });
  if (cancelled) throw new Error('NIDHI_SHARE_APPLICATION_CANCELLED');
}

export function shareRefundReversalDraft(application: Pick<NidhiShareApplication, 'id' | 'subscriptionEventId'>, businessDate: string) {
  if (!application.subscriptionEventId) throw new Error('NIDHI_SHARE_SUBSCRIPTION_REQUIRED');
  return {
    originalId: application.subscriptionEventId,
    sourceRef: `share-refund-${application.id.toLowerCase()}`.slice(0, 128),
    sequence: 1,
    businessDate,
  };
}

export function postNidhiShareSubscription(
  actor: Actor, matrix: NidhiPostingMatrix, id: string, businessDate: string, decisionId: string, settlementLineId: string,
) {
  const { tenantId, appType, branchId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const application = await scopedApplication(tx, actor, id);
    await assertApplicationNotCancelledInTx(tx, tenantId, application.id);
    if (!application.subscriptionEventId) {
      await requireNidhiMemberForSharePurchase(tx, actor, application.memberProfileId);
      const terms = await currentNidhiShareTerms(tx, actor);
      if (terms.id !== application.termsId) throw new Error('NIDHI_SHARE_TERMS_CHANGED');
    }
    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      ...shareSubscriptionDraft(application, businessDate), decisionId, settlementLineId,
    });
    if (application.subscriptionEventId && application.subscriptionEventId !== event.id) throw new Error('NIDHI_SHARE_SUBSCRIPTION_CONFLICT');
    if (!application.subscriptionEventId) {
      await tx.nidhiShareApplication.update({ where: { id, tenantId, appType, branchId }, data: { subscriptionEventId: event.id } });
      const onboarding = await tx.nidhiOnboardingCase.findFirst({
        where: { tenantId, appType, branchId, admissionShareAppId: id, stage: 'SHARE_PAYMENT_PENDING' },
        select: { id: true, revisionNo: true },
      });
      if (onboarding) {
        const rev = await tx.nidhiOnboardingRevision.findFirstOrThrow({
          where: { caseId: onboarding.id, number: onboarding.revisionNo },
          select: { id: true },
        });
        await tx.nidhiOnboardingCase.update({
          where: { id: onboarding.id },
          data: { stage: 'SHARE_ALLOTMENT_PENDING', version: { increment: 1 } },
        });
        await tx.nidhiOnboardingEvent.create({
          data: {
            caseId: onboarding.id,
            revisionId: rev.id,
            action: 'ADMISSION_SHARE_PAYMENT_CONFIRMED',
            actorId: actor.userId,
            actorRole: actor.role,
            detail: { applicationId: id, financialEventId: event.id },
          },
        });
      }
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
    await assertApplicationNotCancelledInTx(tx, tenantId, application.id);
    if (!application.allotment) {
      await requireNidhiMemberForSharePurchase(tx, actor, application.memberProfileId);
      if (!application.subscriptionEvent || application.subscriptionEvent.reversal || application.subscriptionEvent.businessDate > date) {
        throw new Error('NIDHI_SHARE_SUBSCRIPTION_REQUIRED');
      }
      await assertWithinAuthorizedCapitalInTx(tx, actor, application.shareCount);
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
    const onboarding = await tx.nidhiOnboardingCase.findFirst({
      where: { tenantId, appType, branchId, admissionShareAppId: id, stage: 'SHARE_ALLOTMENT_PENDING' },
      select: { id: true, revisionNo: true },
    });
    if (onboarding) {
      const [terms, held, rev] = await Promise.all([
        currentNidhiShareTerms(tx, actor),
        nidhiMemberShareCount(tx, actor, row.memberProfileId),
        tx.nidhiOnboardingRevision.findFirstOrThrow({
          where: { caseId: onboarding.id, number: onboarding.revisionNo },
          select: { id: true },
        }),
      ]);
      if (held >= terms.minimumAdmissionShares) {
        await tx.nidhiOnboardingCase.update({
          where: { id: onboarding.id },
          data: { stage: 'ACTIVATION_PENDING', version: { increment: 1 } },
        });
        await tx.nidhiOnboardingEvent.create({
          data: {
            caseId: onboarding.id,
            revisionId: rev.id,
            action: 'ADMISSION_SHARES_ALLOTTED',
            actorId: actor.userId,
            actorRole: actor.role,
            detail: { applicationId: id, allotmentId: row.id, certificateNo: row.certificateNo, heldShares: held },
          },
        });
      }
    }
    return row;
  });
}

const cancelOrRefundSchema = z.object({
  applicationId: nidhiReference,
  businessDate: z.iso.date(),
  reason: z.string().trim().min(3).max(255),
  evidenceHash: nidhiEvidenceHash,
  decisionId: nidhiReference.optional(),
  settlementLineId: nidhiReference.optional(),
}).strict();

export function cancelOrRefundNidhiShareApplication(
  actor: Actor,
  _matrix: NidhiPostingMatrix,
  input: z.input<typeof cancelOrRefundSchema>,
) {
  const parsed = cancelOrRefundSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    const application = await scopedApplication(tx, actor, parsed.applicationId);
    const existingLog = await tx.auditLog.findFirst({
      where: {
        tenantId: actor.tenantId,
        entityType: 'nidhi_share_application',
        entityId: application.id,
        action: { in: ['nidhi_share_application_cancelled', 'nidhi_share_application_refunded'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (existingLog) {
      return {
        applicationId: application.id,
        status: existingLog.action === 'nidhi_share_application_refunded' ? 'REFUNDED' as const : 'CANCELLED' as const,
        replayed: true,
        refundEventId: application.subscriptionEvent?.reversal?.id ?? null,
      };
    }

    if (application.allotment && !application.allotment.event.reversal) {
      throw new Error('NIDHI_SHARE_APPLICATION_ALREADY_ALLOTTED');
    }

    if (application.subscriptionEventId && !application.subscriptionEvent?.reversal) {
      await lockSandboxLedger(tx, actor, 'check');
      if (!parsed.decisionId) throw new Error('NIDHI_LEDGER_POLICY_REQUIRED');
      if (!parsed.settlementLineId) throw new Error('NIDHI_LEDGER_BANK_EVIDENCE_REQUIRED');
      const draft = shareRefundReversalDraft(application, parsed.businessDate);
      const { event: refundEvent } = await reverseNidhiSandboxEventInTx(tx, actor, {
        ...draft,
        decisionId: parsed.decisionId,
        settlementLineId: parsed.settlementLineId,
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: 'nidhi_share_application_refunded',
          entityType: 'nidhi_share_application',
          entityId: application.id,
          newValue: JSON.stringify({
            refundEventId: refundEvent.id,
            settlementLineId: parsed.settlementLineId,
            reason: parsed.reason,
            evidenceHash: parsed.evidenceHash,
          }),
        },
      });
      return {
        applicationId: application.id,
        status: 'REFUNDED' as const,
        replayed: false,
        refundEventId: refundEvent.id,
      };
    }

    await lockSandboxLedger(tx, actor, 'make');
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_share_application_cancelled',
        entityType: 'nidhi_share_application',
        entityId: application.id,
        newValue: JSON.stringify({
          reason: parsed.reason,
          evidenceHash: parsed.evidenceHash,
          businessDate: parsed.businessDate,
        }),
      },
    });
    return {
      applicationId: application.id,
      status: 'CANCELLED' as const,
      replayed: false,
      refundEventId: null,
    };
  });
}
