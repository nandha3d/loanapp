import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '../activation';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { NIDHI_APP_TYPE } from '../edition';
import { recordSandboxPolicyDecision, type NidhiPolicyActor } from '../policyStore';
import { validateCompanyPolicyAgainstStatutoryBounds } from '../regulatory/bundleService';
import { depositCalendarDay } from './calculation';
import { computeCompanyDepositsAsOfDateInTx } from '../companyDepositAsOf';
import { deriveRule14ReferenceFromCalendars, evaluateReserveInvestmentSchedule } from '../phase1Calculators';
import { computeRule14ReferenceDate } from '../reports';
import { depositLimitsIntent } from './products';
import { DepositDecimal, depositMonths } from './terms';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

export function normalizeRatePctInput(raw: string | number): string {
  const cleaned = String(raw ?? '').trim().replace(/%$/, '').replace(/\s+/g, '');
  if (!cleaned) throw new Error('NIDHI_DEPOSIT_RATE_REQUIRED');
  if (!/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/.test(cleaned)) {
    throw new Error('NIDHI_DEPOSIT_RATE_INVALID');
  }
  const parsed = new DepositDecimal(cleaned);
  if (parsed.lte(0) || parsed.gt(100)) throw new Error('NIDHI_DEPOSIT_RATE_INVALID');
  return parsed.toFixed(6);
}

export function normalizeMoneyDecimalInput(raw: string | number): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[₹,\s]/g, '')
    .replace(/\/-$/, '');
  if (!cleaned) throw new Error('NIDHI_DEPOSIT_AMOUNT_REQUIRED');
  const validated = nidhiMoney.parse(cleaned);
  const dec = new DepositDecimal(validated);
  if (!dec.gt(0)) throw new Error('NIDHI_DEPOSIT_AMOUNT_INVALID');
  return dec.toFixed(2);
}

export const branchAllocationSchema = z.object({
  branchId: nidhiReference,
  branchName: z.string().trim().min(1).max(191).optional(),
  allocatedCap: nidhiMoney,
}).strict();

export const policyRevisionDraftSchema = z.object({
  revisionId: nidhiReference.optional(),
  policyVersionId: nidhiReference,
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date(),
  minimumFdMonths: depositMonths,
  minimumRdMonths: depositMonths,
  maximumMonths: depositMonths,
  maximumRate: z.union([z.string(), z.number()]).transform(normalizeRatePctInput),
  maximumDepositLiability: z.union([z.string(), z.number()]).transform(normalizeMoneyDecimalInput),
  branchAllocations: z.array(branchAllocationSchema).max(50).optional(),
  notes: z.string().trim().max(500).optional(),
  evidenceHash: nidhiEvidenceHash.optional(),
}).strict().refine(
  (row) =>
    row.effectiveFrom < row.effectiveTo &&
    row.maximumMonths >= row.minimumFdMonths &&
    row.maximumMonths >= row.minimumRdMonths,
  { message: 'NIDHI_DEPOSIT_POLICY_RANGE_INVALID' },
);

async function loadLatestApprovedApplicability(tx: Tx, tenantId: string, appType: string) {
  const appProfile = await tx.nidhiCompanyApplicabilityProfile.findFirst({
    where: { tenantId, appType, approvedAt: { not: null } },
    orderBy: { revision: 'desc' },
    select: {
      id: true,
      revision: true,
      auditedPaidUpCapital: true,
      auditedFreeReserves: true,
      accumulatedLosses: true,
      intangibleAssets: true,
      externalDepositRateCapPct: true,
      externalRateSourceRef: true,
      auditedStatementDate: true,
    },
  });
  const auditedNof =
    appProfile?.auditedPaidUpCapital && appProfile.auditedFreeReserves
      ? appProfile.auditedPaidUpCapital
        .plus(appProfile.auditedFreeReserves)
        .minus(appProfile.accumulatedLosses ?? 0)
        .minus(appProfile.intangibleAssets ?? 0)
        .toFixed(2)
      : null;
  return { appProfile, auditedNof };
}

function validatePolicyBoundsAndAllocations(input: {
  auditedNof: string | null;
  externalDepositRateCapPct: string | null;
  minimumFdMonths: number;
  minimumRdMonths: number;
  maximumMonths: number;
  maximumRate: string;
  maximumDepositLiability: string;
  branchAllocations?: Array<{ branchId: string; allocatedCap: string }>;
}) {
  const bounds = validateCompanyPolicyAgainstStatutoryBounds({
    auditedNof: input.auditedNof,
    maximumDepositLiability: input.maximumDepositLiability,
    maximumDepositRatePct: input.maximumRate,
    externalDepositRateCapPct: input.externalDepositRateCapPct,
    minimumFdMonths: input.minimumFdMonths,
    minimumRdMonths: input.minimumRdMonths,
    maximumDepositMonths: input.maximumMonths,
  });
  if (!bounds.valid) {
    throw new Error(bounds.code);
  }
  if (input.branchAllocations && input.branchAllocations.length > 0) {
    const seen = new Set<string>();
    let totalAlloc = new DepositDecimal(0);
    for (const item of input.branchAllocations) {
      if (seen.has(item.branchId)) throw new Error('NIDHI_DEPOSIT_BRANCH_ALLOCATION_DUPLICATE');
      seen.add(item.branchId);
      totalAlloc = totalAlloc.plus(item.allocatedCap);
    }
    if (totalAlloc.gt(input.maximumDepositLiability)) {
      throw new Error('NIDHI_DEPOSIT_BRANCH_ALLOCATION_EXCEEDS_CAP');
    }
  }
}

export function saveDepositPolicyRevisionDraft(
  actor: Actor,
  rawInput: z.input<typeof policyRevisionDraftSchema>,
) {
  const parsed = policyRevisionDraftSchema.parse(rawInput);
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const from = depositCalendarDay(parsed.effectiveFrom);
  const to = depositCalendarDay(parsed.effectiveTo);
  const evidenceHash = parsed.evidenceHash ?? createHash('sha256').update(JSON.stringify({
    tenantId,
    policyVersionId: parsed.policyVersionId,
    effectiveFrom: parsed.effectiveFrom,
    effectiveTo: parsed.effectiveTo,
    minimumFdMonths: parsed.minimumFdMonths,
    minimumRdMonths: parsed.minimumRdMonths,
    maximumMonths: parsed.maximumMonths,
    maximumRate: parsed.maximumRate,
    maximumDepositLiability: parsed.maximumDepositLiability,
  })).digest('hex');

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const policy = await tx.nidhiPolicyVersion.findFirst({
      where: { id: parsed.policyVersionId, tenantId, appType, approval: { isNot: null } },
      select: { id: true },
    });
    if (!policy) throw new Error('NIDHI_POLICY_VERSION_REQUIRED');

    const { appProfile, auditedNof } = await loadLatestApprovedApplicability(tx, tenantId, appType);
    validatePolicyBoundsAndAllocations({
      auditedNof,
      externalDepositRateCapPct: appProfile?.externalDepositRateCapPct?.toFixed(2) ?? null,
      minimumFdMonths: parsed.minimumFdMonths,
      minimumRdMonths: parsed.minimumRdMonths,
      maximumMonths: parsed.maximumMonths,
      maximumRate: parsed.maximumRate,
      maximumDepositLiability: parsed.maximumDepositLiability,
      branchAllocations: parsed.branchAllocations,
    });

    if (parsed.revisionId) {
      const existing = await tx.nidhiDepositPolicyRevision.findFirstOrThrow({
        where: { id: parsed.revisionId, tenantId, appType },
      });
      if (!['DRAFT', 'RETURNED'].includes(existing.status)) {
        throw new Error('NIDHI_DEPOSIT_POLICY_IMMUTABLE');
      }
      if (existing.makerId !== makerId && existing.status === 'DRAFT') {
        throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
      }
      return tx.nidhiDepositPolicyRevision.update({
        where: { id: existing.id },
        data: {
          status: 'DRAFT',
          effectiveFrom: from,
          effectiveTo: to,
          minimumFdMonths: parsed.minimumFdMonths,
          minimumRdMonths: parsed.minimumRdMonths,
          maximumMonths: parsed.maximumMonths,
          maximumRate: parsed.maximumRate,
          maximumDepositLiability: parsed.maximumDepositLiability,
          branchAllocations: (parsed.branchAllocations ?? []) as Prisma.InputJsonValue,
          notes: parsed.notes ?? null,
          returnReason: null,
          evidenceHash,
          makerId,
        },
      });
    }

    const latest = await tx.nidhiDepositPolicyRevision.findFirst({
      where: { tenantId, appType, policyVersionId: parsed.policyVersionId },
      orderBy: { revisionNumber: 'desc' },
      select: { id: true, revisionNumber: true, status: true },
    });
    const nextRevision = (latest?.revisionNumber ?? 0) + 1;
    const supersedesId = latest && ['ACTIVE', 'SCHEDULED_FUTURE', 'AUTHORIZED'].includes(latest.status)
      ? latest.id
      : null;

    return tx.nidhiDepositPolicyRevision.create({
      data: {
        tenantId,
        appType,
        branchId,
        policyVersionId: parsed.policyVersionId,
        revisionNumber: nextRevision,
        status: 'DRAFT',
        effectiveFrom: from,
        effectiveTo: to,
        minimumFdMonths: parsed.minimumFdMonths,
        minimumRdMonths: parsed.minimumRdMonths,
        maximumMonths: parsed.maximumMonths,
        maximumRate: parsed.maximumRate,
        maximumDepositLiability: parsed.maximumDepositLiability,
        branchAllocations: (parsed.branchAllocations ?? []) as Prisma.InputJsonValue,
        notes: parsed.notes ?? null,
        evidenceHash,
        supersedesId,
        makerId,
      },
    });
  });
}

export function submitDepositPolicyRevision(actor: Actor, revisionId: string) {
  const id = nidhiReference.parse(revisionId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const rev = await tx.nidhiDepositPolicyRevision.findFirstOrThrow({
      where: { id, tenantId: actor.tenantId, appType: actor.appType },
    });
    if (!['DRAFT', 'RETURNED'].includes(rev.status)) {
      throw new Error('NIDHI_DEPOSIT_POLICY_STATE');
    }
    const { appProfile, auditedNof } = await loadLatestApprovedApplicability(tx, actor.tenantId, actor.appType);
    validatePolicyBoundsAndAllocations({
      auditedNof,
      externalDepositRateCapPct: appProfile?.externalDepositRateCapPct?.toFixed(2) ?? null,
      minimumFdMonths: rev.minimumFdMonths,
      minimumRdMonths: rev.minimumRdMonths,
      maximumMonths: rev.maximumMonths,
      maximumRate: rev.maximumRate.toFixed(6),
      maximumDepositLiability: rev.maximumDepositLiability.toFixed(2),
      branchAllocations: Array.isArray(rev.branchAllocations)
        ? (rev.branchAllocations as Array<{ branchId: string; allocatedCap: string }>)
        : undefined,
    });

    const payloadHash = createHash('sha256').update(JSON.stringify({
      revisionId: rev.id,
      revisionNumber: rev.revisionNumber,
      policyVersionId: rev.policyVersionId,
      effectiveFrom: rev.effectiveFrom.toISOString().slice(0, 10),
      effectiveTo: rev.effectiveTo.toISOString().slice(0, 10),
      minimumFdMonths: rev.minimumFdMonths,
      minimumRdMonths: rev.minimumRdMonths,
      maximumMonths: rev.maximumMonths,
      maximumRate: rev.maximumRate.toFixed(6),
      maximumDepositLiability: rev.maximumDepositLiability.toFixed(2),
      evidenceHash: rev.evidenceHash,
    })).digest('hex');

    const workflow = await tx.nidhiWorkflowRequest.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        operationKind: 'approveDepositLimits',
        subjectRef: rev.id,
        subjectLabel: `Deposit policy v${rev.revisionNumber}`,
        businessRef: `policy-rev-v${rev.revisionNumber}`.slice(0, 128),
        amount: rev.maximumDepositLiability,
        stage: 'SUBMITTED',
        executionStatus: 'NOT_STARTED',
        revision: rev.revisionNumber,
        makerId: actor.userId,
        payloadHash,
        payloadJson: {
          kind: 'approveDepositLimits',
          policyRevisionId: rev.id,
          policyVersionId: rev.policyVersionId,
          revisionNumber: rev.revisionNumber,
        } as Prisma.InputJsonValue,
        checksJson: [] as Prisma.InputJsonValue,
        evidenceArtifactIds: [] as Prisma.InputJsonValue,
        correlationId: randomUUID(),
        remediationPath: `/nidhi/app/deposits?tab=schemes&sub=policy&revisionId=${encodeURIComponent(rev.id)}`,
        submittedAt: new Date(),
      },
    });

    await tx.nidhiWorkflowRevision.create({
      data: {
        requestId: workflow.id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        revision: rev.revisionNumber,
        eventType: 'SUBMITTED',
        actorId: actor.userId,
        actorRole: actor.role,
        payloadHash,
        snapshotJson: { policyRevisionId: rev.id, revisionNumber: rev.revisionNumber } as Prisma.InputJsonValue,
      },
    });

    const updated = await tx.nidhiDepositPolicyRevision.update({
      where: { id: rev.id },
      data: {
        status: 'SUBMITTED',
        workflowRequestId: workflow.id,
        submittedAt: new Date(),
        returnReason: null,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_policy_revision_submitted',
        entityType: 'nidhi_deposit_policy_revision',
        entityId: rev.id,
        newValue: JSON.stringify({ revisionNumber: rev.revisionNumber, workflowRequestId: workflow.id }),
      },
    });

    return updated;
  });
}

export async function syncEffectivePolicyRevisionToLimitsInTx(
  tx: Tx,
  actor: Pick<Actor, 'tenantId' | 'appType' | 'branchId'>,
  businessDateIso: string,
) {
  const bDate = depositCalendarDay(businessDateIso);
  const scheduled = await tx.nidhiDepositPolicyRevision.findMany({
    where: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      status: 'SCHEDULED_FUTURE',
      effectiveFrom: { lte: bDate },
      effectiveTo: { gt: bDate },
    },
    orderBy: [{ effectiveFrom: 'asc' }, { revisionNumber: 'asc' }],
  });

  for (const rev of scheduled) {
    await tx.nidhiDepositPolicyRevision.updateMany({
      where: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        policyVersionId: rev.policyVersionId,
        status: 'ACTIVE',
        id: { not: rev.id },
      },
      data: { status: 'SUPERSEDED' },
    });
    await tx.nidhiDepositPolicyRevision.update({
      where: { id: rev.id },
      data: { status: 'ACTIVE' },
    });
    const existingLimits = await tx.nidhiDepositLimits.findUnique({
      where: {
        tenantId_appType_policyVersionId: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          policyVersionId: rev.policyVersionId,
        },
      },
    });
    if (!existingLimits) {
      await tx.nidhiDepositLimits.create({
        data: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: rev.branchId,
          policyVersionId: rev.policyVersionId,
          activePolicyRevisionId: rev.id,
          minimumFdMonths: rev.minimumFdMonths,
          minimumRdMonths: rev.minimumRdMonths,
          maximumMonths: rev.maximumMonths,
          maximumRate: rev.maximumRate,
          maximumDepositLiability: rev.maximumDepositLiability,
          branchAllocations: (rev.branchAllocations ?? []) as Prisma.InputJsonValue,
          companyExposureIncludePending: rev.companyExposureIncludePending,
          evidenceHash: rev.evidenceHash,
          makerId: rev.makerId,
          checkerId: rev.checkerId,
          approvedAt: rev.approvedAt,
        },
      });
    } else if (!existingLimits.approvedAt) {
      await tx.nidhiDepositLimits.update({
        where: {
          tenantId_appType_policyVersionId: {
            tenantId: actor.tenantId,
            appType: actor.appType,
            policyVersionId: rev.policyVersionId,
          },
        },
        data: {
          activePolicyRevisionId: rev.id,
          minimumFdMonths: rev.minimumFdMonths,
          minimumRdMonths: rev.minimumRdMonths,
          maximumMonths: rev.maximumMonths,
          maximumRate: rev.maximumRate,
          maximumDepositLiability: rev.maximumDepositLiability,
          branchAllocations: (rev.branchAllocations ?? []) as Prisma.InputJsonValue,
          companyExposureIncludePending: rev.companyExposureIncludePending,
          evidenceHash: rev.evidenceHash,
          makerId: rev.makerId,
          checkerId: rev.checkerId,
          approvedAt: rev.approvedAt,
        },
      });
    }
  }
}

export async function reviewDepositPolicyRevision(
  actor: Actor,
  input: {
    revisionId: string;
    action: 'APPROVE' | 'RETURN' | 'REJECT';
    reason?: string;
    businessDate: string;
  },
) {
  const id = nidhiReference.parse(input.revisionId);
  const bDate = sandboxLedgerBusinessDay(input.businessDate);

  const reviewed = await runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const rev = await tx.nidhiDepositPolicyRevision.findFirstOrThrow({
      where: { id, tenantId: actor.tenantId, appType: actor.appType },
    });
    if (rev.makerId === actor.userId) {
      throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    }
    if (!['SUBMITTED'].includes(rev.status)) {
      throw new Error('NIDHI_DEPOSIT_POLICY_STATE');
    }

    if (input.action === 'RETURN' || input.action === 'REJECT') {
      const reason = input.reason?.trim() || 'Review returned for correction';
      const nextStatus = input.action === 'RETURN' ? 'RETURNED' : 'REJECTED';
      const updated = await tx.nidhiDepositPolicyRevision.update({
        where: { id: rev.id },
        data: {
          status: nextStatus,
          checkerId: actor.userId,
          reviewedAt: new Date(),
          returnReason: reason,
        },
      });
      if (rev.workflowRequestId) {
        await tx.nidhiWorkflowRequest.update({
          where: { id: rev.workflowRequestId },
          data: {
            stage: nextStatus,
            checkerId: actor.userId,
            returnReason: input.action === 'RETURN' ? reason : null,
            reviewNotes: reason,
            reviewedAt: new Date(),
          },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: input.action === 'RETURN' ? 'nidhi_deposit_policy_revision_returned' : 'nidhi_deposit_policy_revision_rejected',
          entityType: 'nidhi_deposit_policy_revision',
          entityId: rev.id,
          newValue: JSON.stringify({ revisionNumber: rev.revisionNumber, reason }),
        },
      });
      return { updated, recordDecision: false as const };
    }

    // Revalidate statutory bounds against current audited NOF & external rate cap
    const { appProfile, auditedNof } = await loadLatestApprovedApplicability(tx, actor.tenantId, actor.appType);
    try {
      validatePolicyBoundsAndAllocations({
        auditedNof,
        externalDepositRateCapPct: appProfile?.externalDepositRateCapPct?.toFixed(2) ?? null,
        minimumFdMonths: rev.minimumFdMonths,
        minimumRdMonths: rev.minimumRdMonths,
        maximumMonths: rev.maximumMonths,
        maximumRate: rev.maximumRate.toFixed(6),
        maximumDepositLiability: rev.maximumDepositLiability.toFixed(2),
        branchAllocations: Array.isArray(rev.branchAllocations)
          ? (rev.branchAllocations as Array<{ branchId: string; allocatedCap: string }>)
          : undefined,
      });
    } catch {
      throw new Error('NIDHI_POLICY_INPUTS_STALE');
    }

    const isImmediate = rev.effectiveFrom.getTime() <= bDate.getTime() && rev.effectiveTo.getTime() > bDate.getTime();
    const now = new Date();
    const nextStatus = isImmediate ? 'ACTIVE' : 'SCHEDULED_FUTURE';

    if (isImmediate) {
      await tx.nidhiDepositPolicyRevision.updateMany({
        where: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          policyVersionId: rev.policyVersionId,
          status: 'ACTIVE',
          id: { not: rev.id },
        },
        data: { status: 'SUPERSEDED' },
      });
    }

    const updated = await tx.nidhiDepositPolicyRevision.update({
      where: { id: rev.id },
      data: {
        status: nextStatus,
        checkerId: actor.userId,
        reviewedAt: now,
        approvedAt: now,
      },
    });

    const existingLimits = await tx.nidhiDepositLimits.findUnique({
      where: {
        tenantId_appType_policyVersionId: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          policyVersionId: rev.policyVersionId,
        },
      },
    });

    if (!existingLimits) {
      await tx.nidhiDepositLimits.create({
        data: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: rev.branchId,
          policyVersionId: rev.policyVersionId,
          activePolicyRevisionId: rev.id,
          minimumFdMonths: rev.minimumFdMonths,
          minimumRdMonths: rev.minimumRdMonths,
          maximumMonths: rev.maximumMonths,
          maximumRate: rev.maximumRate,
          maximumDepositLiability: rev.maximumDepositLiability,
          branchAllocations: (rev.branchAllocations ?? []) as Prisma.InputJsonValue,
          companyExposureIncludePending: rev.companyExposureIncludePending,
          evidenceHash: rev.evidenceHash,
          makerId: rev.makerId,
          checkerId: actor.userId,
          approvedAt: now,
        },
      });
    } else if (!existingLimits.approvedAt && isImmediate) {
      await tx.nidhiDepositLimits.update({
        where: {
          tenantId_appType_policyVersionId: {
            tenantId: actor.tenantId,
            appType: actor.appType,
            policyVersionId: rev.policyVersionId,
          },
        },
        data: {
          activePolicyRevisionId: rev.id,
          minimumFdMonths: rev.minimumFdMonths,
          minimumRdMonths: rev.minimumRdMonths,
          maximumMonths: rev.maximumMonths,
          maximumRate: rev.maximumRate,
          maximumDepositLiability: rev.maximumDepositLiability,
          branchAllocations: (rev.branchAllocations ?? []) as Prisma.InputJsonValue,
          companyExposureIncludePending: rev.companyExposureIncludePending,
          evidenceHash: rev.evidenceHash,
          makerId: rev.makerId,
          checkerId: actor.userId,
          approvedAt: now,
        },
      });
    }

    if (rev.workflowRequestId) {
      await tx.nidhiWorkflowRequest.update({
        where: { id: rev.workflowRequestId },
        data: {
          stage: 'EXECUTED',
          executionStatus: 'POSTED',
          checkerId: actor.userId,
          reviewedAt: now,
          executedAt: now,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_deposit_policy_revision_approved',
        entityType: 'nidhi_deposit_policy_revision',
        entityId: rev.id,
        newValue: JSON.stringify({ revisionNumber: rev.revisionNumber, status: nextStatus }),
      },
    });

    return { updated, recordDecision: true as const, limitsRow: existingLimits };
  });

  if (reviewed.recordDecision) {
    const limitsRow = await prisma.nidhiDepositLimits.findUnique({
      where: {
        tenantId_appType_policyVersionId: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          policyVersionId: reviewed.updated.policyVersionId,
        },
      },
    });
    if (limitsRow) {
      const makerUser = await prisma.user.findUnique({ where: { id: reviewed.updated.makerId }, select: { role: true } });
      const makerActorForRev = { ...actor, userId: reviewed.updated.makerId, role: makerUser?.role ?? 'admin' };
      const intent = depositLimitsIntent(makerActorForRev, limitsRow);
      await recordSandboxPolicyDecision(
        makerActorForRev,
        {
          decisionRef: intent,
          command: 'approveDepositLimits',
          subjectRef: limitsRow.id,
          facts: {
            tenantId: actor.tenantId,
            appType: actor.appType,
            branchId: actor.branchId,
            ref: `policy-rev-${reviewed.updated.id}`,
            command: 'approveDepositLimits',
            subjectId: limitsRow.id,
            policyVersionId: reviewed.updated.policyVersionId,
            observedAt: new Date(),
            validUntil: reviewed.updated.effectiveTo,
            existingObligation: true,
            rules: { N01: 'PASS', N04: 'PASS', N05: 'PASS', N07: 'PASS' },
          },
        },
      ).catch(() => null);
    }
  }

  return reviewed.updated;
}

export type DepositReadinessStatus =
  | 'ACTIVE'
  | 'APPROVED_FUTURE'
  | 'PENDING_REVIEW'
  | 'DRAFT'
  | 'EXPIRED'
  | 'RETIRED'
  | 'NEEDS_RECONCILIATION'
  | 'BLOCKED_BY_LAW'
  | 'MISSING';

export type DepositReadinessRow = {
  code: string;
  titleKey: string;
  status: DepositReadinessStatus;
  observedValue: string;
  requiredValue: string;
  effectiveOrSourceDate: string | null;
  responsibleRole: 'MAKER' | 'CHECKER' | 'FINANCE' | 'NONE';
  actionRoute: string;
  actionLabelKey: string;
  pendingTaskId?: string | null;
};

export async function getDepositReadiness(actor: Actor, businessDateIso: string) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const bDate = depositCalendarDay(businessDateIso);
  const periodKey = businessDateIso.slice(0, 7);
  const { matrix } = buildSandboxLedgerMatrixSummary();

  const expectedRule14RefIso = computeRule14ReferenceDate(businessDateIso);

  const [
    applicability,
    statutoryInput,
    policyVersion,
    policyRevisions,
    legacyLimits,
    shareTerms,
    productVersions,
    retiredApprovals,
    bankAccountCount,
    openPeriod,
    openTellerSession,
    coaCount,
    withholdingCount,
    approvedCalendars,
    approvedClosureCount,
    approvedDisclosureCount,
  ] = await Promise.all([
    prisma.nidhiCompanyApplicabilityProfile.findFirst({
      where: {
        ...tenantScope,
        approvedAt: { not: null },
        effectiveFrom: { lte: bDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: bDate } }],
      },
      orderBy: { revision: 'desc' },
    }),
    prisma.nidhiStatutoryInput.findFirst({
      where: {
        ...tenantScope,
        approvedAt: { not: null },
        effectiveFrom: { lte: bDate },
        effectiveTo: { gte: bDate },
      },
      orderBy: [{ asOfDate: 'desc' }, { approvedAt: 'desc' }],
    }),
    prisma.nidhiPolicyVersion.findFirst({
      where: {
        ...tenantScope,
        approval: { isNot: null },
        appliesFrom: { lte: bDate },
        appliesUntil: { gt: bDate },
      },
      orderBy: { appliesFrom: 'desc' },
      include: { approval: true },
    }),
    prisma.nidhiDepositPolicyRevision.findMany({
      where: tenantScope,
      orderBy: [{ revisionNumber: 'desc' }],
      take: 10,
    }),
    prisma.nidhiDepositLimits.findMany({
      where: tenantScope,
      orderBy: { approvedAt: 'desc' },
      take: 5,
    }),
    prisma.nidhiShareTerms.findFirst({
      where: { ...scope, approvedAt: { not: null } },
      orderBy: { revisionNumber: 'desc' },
    }),
    prisma.nidhiDepositProductVersion.findMany({
      where: scope,
      include: { product: true },
      orderBy: [{ effectiveFrom: 'desc' }, { revisionNumber: 'desc' }],
    }),
    prisma.accountingApproval.findMany({
      where: { tenantId: actor.tenantId, entityType: 'nidhi_deposit_product_retire', status: 'approved' },
      select: { entityId: true },
    }),
    prisma.bankAccount.count({ where: { ...scope, isActive: true } }),
    prisma.accountingPeriod.findUnique({
      where: { tenantId_appType_periodKey: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, periodKey } },
    }),
    prisma.nidhiTellerSession.findUnique({
      where: { tenantId_appType_branchId_businessDate: { ...scope, businessDate: bDate } },
      select: { id: true, status: true },
    }),
    prisma.account.count({
      where: {
        tenantId: actor.tenantId,
        isActive: true,
        deletedAt: null,
        code: { in: Object.values(matrix.accounts) },
      },
    }),
    prisma.nidhiWithholdingPolicy.count({
      where: {
        ...tenantScope,
        approvedAt: { not: null },
        appliesFrom: { lte: bDate },
        appliesUntil: { gt: bDate },
      },
    }),
    prisma.nidhiWorkingDayCalendar.findMany({
      where: {
        ...tenantScope,
        status: 'APPROVED',
        effectiveFrom: { lte: bDate },
      },
      orderBy: [{ yearMonth: 'desc' }, { calendarVersion: 'desc' }],
      take: 24,
    }),
    prisma.nidhiClosurePolicyRevision.count({
      where: {
        ...tenantScope,
        status: 'ACTIVE',
        approvedAt: { not: null },
        effectiveFrom: { lte: bDate },
        effectiveTo: { gt: bDate },
      },
    }),
    prisma.nidhiDisclosureTemplateRevision.count({
      where: {
        ...tenantScope,
        status: 'ACTIVE',
        approvedAt: { not: null },
        effectiveFrom: { lte: bDate },
        effectiveTo: { gt: bDate },
      },
    }),
  ]);

  const retiredSet = new Set(retiredApprovals.map((r) => r.entityId));
  const activePolicyRev =
    policyRevisions.find((r) => r.status === 'ACTIVE' && r.effectiveFrom <= bDate && r.effectiveTo > bDate) ??
    policyRevisions.find((r) => r.status === 'SCHEDULED_FUTURE' && r.effectiveFrom <= bDate && r.effectiveTo > bDate);
  const pendingPolicyRev = policyRevisions.find((r) => r.status === 'SUBMITTED');
  const draftPolicyRev = policyRevisions.find((r) => ['DRAFT', 'RETURNED'].includes(r.status));
  const futurePolicyRev = policyRevisions.find((r) => r.status === 'SCHEDULED_FUTURE' && r.effectiveFrom > bDate);
  const legacyApprovedLimit = policyVersion
    ? legacyLimits.find((l) => l.policyVersionId === policyVersion.id && l.approvedAt)
    : undefined;

  const auditedNof =
    applicability?.auditedPaidUpCapital && applicability.auditedFreeReserves
      ? applicability.auditedPaidUpCapital
        .plus(applicability.auditedFreeReserves)
        .minus(applicability.accumulatedLosses ?? 0)
        .minus(applicability.intangibleAssets ?? 0)
      : null;

  const classifySchemeKind = (kind: 'FD' | 'RD'): {
    status: DepositReadinessStatus;
    observed: string;
    date: string | null;
    role: 'MAKER' | 'CHECKER' | 'NONE';
    pendingId: string | null;
  } => {
    const items = productVersions.filter((v) => v.product.kind === kind);
    const active = items.find(
      (v) => v.approvedAt && !retiredSet.has(v.id) && v.effectiveFrom <= bDate && v.effectiveTo > bDate,
    );
    if (active) {
      return {
        status: 'ACTIVE',
        observed: `${active.product.code} (${active.versionCode})`,
        date: active.effectiveFrom.toISOString().slice(0, 10),
        role: 'NONE',
        pendingId: null,
      };
    }
    const pending = items.find((v) => !v.approvedAt && v.status === 'SUBMITTED');
    if (pending) {
      return {
        status: 'PENDING_REVIEW',
        observed: `${pending.product.code} (${pending.versionCode})`,
        date: pending.effectiveFrom.toISOString().slice(0, 10),
        role: 'CHECKER',
        pendingId: pending.workflowRequestId ?? pending.id,
      };
    }
    const future = items.find((v) => v.approvedAt && !retiredSet.has(v.id) && v.effectiveFrom > bDate);
    if (future) {
      return {
        status: 'APPROVED_FUTURE',
        observed: `${future.product.code} (${future.versionCode})`,
        date: future.effectiveFrom.toISOString().slice(0, 10),
        role: 'NONE',
        pendingId: null,
      };
    }
    const draft = items.find((v) => !v.approvedAt && ['DRAFT', 'RETURNED'].includes(v.status));
    if (draft) {
      return {
        status: 'DRAFT',
        observed: `${draft.product.code} (${draft.versionCode})`,
        date: draft.effectiveFrom.toISOString().slice(0, 10),
        role: 'MAKER',
        pendingId: draft.id,
      };
    }
    const expired = items.find((v) => v.approvedAt && v.effectiveTo <= bDate);
    if (expired) {
      return {
        status: 'EXPIRED',
        observed: `${expired.product.code} (${expired.versionCode})`,
        date: expired.effectiveTo.toISOString().slice(0, 10),
        role: 'MAKER',
        pendingId: null,
      };
    }
    const retired = items.find((v) => retiredSet.has(v.id));
    if (retired) {
      return {
        status: 'RETIRED',
        observed: `${retired.product.code} (${retired.versionCode})`,
        date: retired.retiredAt?.toISOString().slice(0, 10) ?? null,
        role: 'MAKER',
        pendingId: null,
      };
    }
    return { status: 'MISSING', observed: '0 active', date: null, role: 'MAKER', pendingId: null };
  };

  const fdState = classifySchemeKind('FD');
  const rdState = classifySchemeKind('RD');

  const limitsStatus: DepositReadinessStatus =
    activePolicyRev || legacyApprovedLimit
      ? 'ACTIVE'
      : pendingPolicyRev
        ? 'PENDING_REVIEW'
        : futurePolicyRev
          ? 'APPROVED_FUTURE'
          : draftPolicyRev
            ? 'DRAFT'
            : 'MISSING';

  const nofMismatch =
    Boolean(applicability && auditedNof && statutoryInput && !statutoryInput.netOwnedFunds.eq(auditedNof));
  const applicabilityBlocked =
    Boolean(applicability && (applicability.declarationStatus === 'REJECTED' || applicability.operatingStatus !== 'SANDBOX_ACTIVE'));
  const applicabilityStatus: DepositReadinessStatus = !applicability || !policyVersion
    ? 'MISSING'
    : applicabilityBlocked
      ? 'BLOCKED_BY_LAW'
      : nofMismatch
        ? 'NEEDS_RECONCILIATION'
        : 'ACTIVE';

  const calResolution = approvedCalendars.length > 0
    ? deriveRule14ReferenceFromCalendars(
      businessDateIso,
      approvedCalendars.map((c) => ({
        id: c.id,
        yearMonth: c.yearMonth,
        calendarVersion: c.calendarVersion,
        lastWorkingDay: c.lastWorkingDay.toISOString().slice(0, 10),
        workingDays: Array.isArray(c.workingDaysJson) ? c.workingDaysJson.map(String) : [],
        rationale: c.rationale,
        effectiveFrom: c.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: c.effectiveTo?.toISOString().slice(0, 10) ?? null,
        approvedAt: c.approvedAt?.toISOString() ?? null,
      })),
    )
    : null;

  const effectiveRule14RefIso = calResolution?.referenceDateIso ?? expectedRule14RefIso;
  const calendarMissing = approvedCalendars.length > 0 && calResolution?.status !== 'RESOLVED';
  const refLedgerDeposits = !calendarMissing
    ? await computeCompanyDepositsAsOfDateInTx(prisma, actor.tenantId, effectiveRule14RefIso)
    : null;

  const statReserveItems = statutoryInput
    ? await prisma.nidhiReserveInvestmentItem.findMany({
      where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, statutoryInputId: statutoryInput.id },
    })
    : [];
  const statReserveEval = statutoryInput && statReserveItems.length > 0
    ? evaluateReserveInvestmentSchedule({
      items: statReserveItems.map((it) => ({
        id: it.id,
        institutionName: it.institutionName,
        instrumentType: it.instrumentType as 'FD_SCHEDULED_BANK' | 'POST_OFFICE_DEPOSIT' | 'GSEC_TREASURY' | 'OTHER',
        instrumentRef: it.instrumentRef,
        ownerEntityName: it.ownerEntityName,
        principalAmount: it.principalAmount.toFixed(2),
        valuationDate: it.valuationDate.toISOString().slice(0, 10),
        maturityDate: it.maturityDate?.toISOString().slice(0, 10) ?? null,
        encumbranceStatus: it.encumbranceStatus as 'UNENCUMBERED' | 'PLEDGED' | 'ENCUMBERED' | 'UNKNOWN',
        evidenceArtifactId: it.evidenceArtifactId,
      })),
      companyLegalName: applicability?.legalName ?? null,
      referenceDateIso: effectiveRule14RefIso,
      evaluationDateIso: businessDateIso,
    })
    : null;

  const rule14RefMatched = statutoryInput?.approvedReserveReferenceDate
    ? !calendarMissing && statutoryInput.approvedReserveReferenceDate.toISOString().slice(0, 10) === effectiveRule14RefIso
    : false;
  const rule14BaseDeposits = refLedgerDeposits
    ? refLedgerDeposits.totalDepositsPaise > BigInt(0)
      ? new DepositDecimal(refLedgerDeposits.totalDepositsFormatted)
      : (applicability?.auditedDepositTotal ?? new DepositDecimal('0.00'))
    : (applicability?.auditedDepositTotal ?? null);
  const rule14Required = rule14BaseDeposits ? rule14BaseDeposits.mul('0.10') : null;
  const effectiveReserveHeld = statReserveEval
    ? new DepositDecimal(statReserveEval.includedTotalFormatted)
    : statutoryInput?.eligibleUnencumberedReserve ?? null;
  const rule14Sufficient = Boolean(
    statutoryInput &&
    !calendarMissing &&
    (refLedgerDeposits?.complete ?? true) &&
    rule14RefMatched &&
    effectiveReserveHeld !== null &&
    rule14Required !== null &&
    effectiveReserveHeld.gte(rule14Required),
  );
  const rule14Status: DepositReadinessStatus = !statutoryInput || calendarMissing
    ? 'NEEDS_RECONCILIATION'
    : rule14Sufficient
      ? 'ACTIVE'
      : 'NEEDS_RECONCILIATION';

  const activeSchemesForGovernance = productVersions.filter(
    (v) => v.approvedAt && !retiredSet.has(v.id) && v.effectiveFrom <= bDate && v.effectiveTo > bDate,
  );
  const schemesWithClosure = activeSchemesForGovernance.filter((v) => {
    const terms = (v.terms ?? {}) as Record<string, unknown>;
    return Boolean(terms.closure && typeof terms.closure === 'object');
  }).length;
  const schemesWithDisclosures = activeSchemesForGovernance.filter((v) => {
    const terms = (v.terms ?? {}) as Record<string, unknown>;
    return Boolean(terms.disclosures && typeof terms.disclosures === 'object');
  }).length;
  const expectedCoaCount = Object.keys(matrix.accounts).length;
  const bankLedgerReady = bankAccountCount > 0 && openPeriod?.status === 'open' && coaCount === expectedCoaCount;
  const hasPhase3Closure = approvedClosureCount > 0;
  const hasPhase3Disclosures = approvedDisclosureCount > 0;
  const taxClosureReady =
    withholdingCount > 0 &&
    hasPhase3Closure &&
    hasPhase3Disclosures &&
    (activeSchemesForGovernance.length === 0 ||
      (schemesWithClosure === activeSchemesForGovernance.length &&
        schemesWithDisclosures === activeSchemesForGovernance.length));

  const rows: DepositReadinessRow[] = [
    {
      code: 'STATUTORY_APPLICABILITY',
      titleKey: 'depReadyStatutoryProfile',
      status: applicabilityStatus,
      observedValue: applicability
        ? `${applicability.legalName} · ${applicability.operatingStatus} · NOF ${auditedNof ? `₹${auditedNof.toFixed(2)}` : 'Missing'}${nofMismatch && statutoryInput ? ` (Stat ₹${statutoryInput.netOwnedFunds.toFixed(2)})` : ''}`
        : 'Missing approved profile',
      requiredValue: 'Approved WP29 applicability & reconciled audited NOF',
      effectiveOrSourceDate: applicability?.auditedStatementDate?.toISOString().slice(0, 10) ?? null,
      responsibleRole: applicabilityStatus === 'ACTIVE' ? 'NONE' : 'FINANCE',
      actionRoute: '/nidhi/app/company/setup?section=applicability',
      actionLabelKey: 'depActionReviewStatutory',
    },
    {
      code: 'RULE_14_RESERVE',
      titleKey: 'depReadyRule14Reserve',
      status: rule14Status,
      observedValue: statutoryInput
        ? `₹${(effectiveReserveHeld ?? statutoryInput.eligibleUnencumberedReserve).toFixed(2)}${rule14Required ? ` / Req ₹${rule14Required.toFixed(2)}` : ''} · Ref ${effectiveRule14RefIso}`
        : 'Statutory inputs unverified for effective period',
      requiredValue: `10% unencumbered reserve on ${effectiveRule14RefIso}`,
      effectiveOrSourceDate: statutoryInput?.approvedReserveReferenceDate?.toISOString().slice(0, 10) ?? effectiveRule14RefIso,
      responsibleRole: rule14Status === 'ACTIVE' ? 'NONE' : 'FINANCE',
      actionRoute: '/nidhi/app/company/setup?section=reserve',
      actionLabelKey: 'depActionReviewStatutory',
    },
    {
      code: 'DEPOSIT_POLICY_LIMITS',
      titleKey: 'depReadyPolicyLimits',
      status: limitsStatus,
      observedValue: activePolicyRev
        ? `v${activePolicyRev.revisionNumber}: FD ${activePolicyRev.minimumFdMonths}–${activePolicyRev.maximumMonths}m, Max ${Number(activePolicyRev.maximumRate).toFixed(2)}%`
        : legacyApprovedLimit
          ? `FD ${legacyApprovedLimit.minimumFdMonths}–${legacyApprovedLimit.maximumMonths}m, Max ${Number(legacyApprovedLimit.maximumRate).toFixed(2)}%`
          : pendingPolicyRev
            ? `v${pendingPolicyRev.revisionNumber} pending review`
            : draftPolicyRev
              ? `v${draftPolicyRev.revisionNumber} draft`
              : 'Not configured',
      requiredValue: 'Approved company rate, tenure & liability cap',
      effectiveOrSourceDate: activePolicyRev?.effectiveFrom.toISOString().slice(0, 10) ?? null,
      responsibleRole: pendingPolicyRev ? 'CHECKER' : (activePolicyRev || legacyApprovedLimit) ? 'NONE' : 'MAKER',
      actionRoute: '/nidhi/app/deposits?tab=schemes&sub=policy',
      actionLabelKey: pendingPolicyRev ? 'depActionReviewPolicy' : 'depActionConfigurePolicy',
      pendingTaskId: pendingPolicyRev?.workflowRequestId ?? null,
    },
    {
      code: 'SHARE_ELIGIBILITY',
      titleKey: 'depReadyShareTerms',
      status: shareTerms ? 'ACTIVE' : 'MISSING',
      observedValue: shareTerms
        ? `FD ${shareTerms.minimumFdShares} / RD ${shareTerms.minimumRdShares} shares`
        : 'Not configured',
      requiredValue: 'Rule 7 minimum qualifying shares (FD ≥ 10, RD ≥ 1)',
      effectiveOrSourceDate: shareTerms?.approvedAt?.toISOString().slice(0, 10) ?? null,
      responsibleRole: shareTerms ? 'NONE' : 'MAKER',
      actionRoute: '/nidhi/app/shares',
      actionLabelKey: 'depActionReviewShares',
    },
    {
      code: 'FD_SCHEME',
      titleKey: 'depReadyFdScheme',
      status: fdState.status,
      observedValue: fdState.observed,
      requiredValue: 'At least 1 active published FD scheme',
      effectiveOrSourceDate: fdState.date,
      responsibleRole: fdState.role,
      actionRoute: fdState.status === 'PENDING_REVIEW'
        ? `/nidhi/app/deposits?tab=schemes&sub=review&versionId=${encodeURIComponent(fdState.pendingId ?? '')}`
        : '/nidhi/app/deposits?tab=schemes&sub=builder&kind=FD',
      actionLabelKey: fdState.status === 'PENDING_REVIEW' ? 'depActionReviewScheme' : 'depActionCreateFdScheme',
      pendingTaskId: fdState.pendingId,
    },
    {
      code: 'RD_SCHEME',
      titleKey: 'depReadyRdScheme',
      status: rdState.status,
      observedValue: rdState.observed,
      requiredValue: 'At least 1 active published RD scheme',
      effectiveOrSourceDate: rdState.date,
      responsibleRole: rdState.role,
      actionRoute: rdState.status === 'PENDING_REVIEW'
        ? `/nidhi/app/deposits?tab=schemes&sub=review&versionId=${encodeURIComponent(rdState.pendingId ?? '')}`
        : '/nidhi/app/deposits?tab=schemes&sub=builder&kind=RD',
      actionLabelKey: rdState.status === 'PENDING_REVIEW' ? 'depActionReviewScheme' : 'depActionCreateRdScheme',
      pendingTaskId: rdState.pendingId,
    },
    {
      code: 'BANK_TELLER_LEDGER',
      titleKey: 'depReadyBankLedger',
      status: bankLedgerReady ? 'ACTIVE' : 'NEEDS_RECONCILIATION',
      observedValue: `Bank ${bankAccountCount}, COA ${coaCount}/${expectedCoaCount}, Period ${openPeriod?.status ?? 'missing'}, Teller ${openTellerSession?.status ?? 'none'}`,
      requiredValue: 'Active bank account, full COA & open period',
      effectiveOrSourceDate: businessDateIso,
      responsibleRole: bankLedgerReady ? 'NONE' : 'FINANCE',
      actionRoute: '/nidhi/app/accounting',
      actionLabelKey: 'depActionReviewAccounting',
    },
    {
      code: 'TAX_CLOSURE_DISCLOSURE',
      titleKey: 'depReadyTaxDisclosure',
      status: taxClosureReady ? 'ACTIVE' : 'NEEDS_RECONCILIATION',
      observedValue: `Tax ${withholdingCount} · Closure ${approvedClosureCount} (schemes ${schemesWithClosure}/${activeSchemesForGovernance.length}) · Disclosures ${approvedDisclosureCount} (schemes ${schemesWithDisclosures}/${activeSchemesForGovernance.length})`,
      requiredValue: 'Approved withholding policy, closure terms & scheme disclosures',
      effectiveOrSourceDate: null,
      responsibleRole: taxClosureReady ? 'NONE' : 'FINANCE',
      actionRoute: '/nidhi/app/company/setup?phase=3',
      actionLabelKey: 'depActionReviewWithholding',
    },
  ];

  return {
    businessDate: businessDateIso,
    sandboxOnlyCertificationNotice: true as const,
    fdReady: fdState.status === 'ACTIVE' && limitsStatus === 'ACTIVE' && applicabilityStatus === 'ACTIVE',
    rdReady: rdState.status === 'ACTIVE' && limitsStatus === 'ACTIVE' && applicabilityStatus === 'ACTIVE',
    auditedNof: auditedNof ? auditedNof.toFixed(2) : null,
    statutoryMaxDepositCap: auditedNof ? auditedNof.times(20).toFixed(2) : null,
    externalRateCapPct: applicability?.externalDepositRateCapPct?.toFixed(2) ?? null,
    rows,
  };
}
