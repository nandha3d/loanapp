import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import {
  recordCustomerPolicyDecision,
  resolveIntentForTarget,
  submitCustomerPolicyEvidence,
  verifyCustomerPolicyEvidence,
  type CustomerDecisionTarget,
} from './customerPolicyDecision';
import { NIDHI_APP_TYPE } from './edition';
import {
  NIDHI_EVIDENCE_CATEGORIES,
  prepareEncryptedEvidence,
  storeEncryptedEvidenceInTx,
  type NidhiEvidenceCategory,
} from './evidenceStorage';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from './policyStore';
import { evaluateWorkflowCompliance, type WorkflowComplianceEvaluation } from './workflowCompliance';

export type WorkflowStage =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'RETURNED'
  | 'REJECTED'
  | 'READY_TO_FINALIZE'
  | 'AUTHORIZED'
  | 'EXECUTED'
  | 'EXPIRED'
  | 'CANCELLED';

export type WorkflowExecutionStatus =
  | 'NOT_STARTED'
  | 'AWAITING_SETTLEMENT'
  | 'POSTED'
  | 'FAILED'
  | 'REVERSED';

const WORKSPACE_ROUTE_BY_TARGET: Record<string, string> = {
  admitMember: '/nidhi/app/members',
  verifyNominees: '/nidhi/app/members',
  exitMembership: '/nidhi/app/members',
  approveShareTerms: '/nidhi/app/shares',
  shareSubscription: '/nidhi/app/shares',
  shareAllotment: '/nidhi/app/shares',
  transferShares: '/nidhi/app/shares',
  declareDividend: '/nidhi/app/shares',
  approveDepositLimits: '/nidhi/app/deposits',
  publishDepositProduct: '/nidhi/app/deposits',
  openDeposit: '/nidhi/app/deposits',
  fundFixedDeposit: '/nidhi/app/deposits',
  postRdReceipt: '/nidhi/app/deposits',
  accrualCorrection: '/nidhi/app/deposits',
  approveSettlement: '/nidhi/app/deposits',
  settlementLiability: '/nidhi/app/deposits',
  maturityPayout: '/nidhi/app/deposits',
  unclaimedClaim: '/nidhi/app/deposits',
  sanctionLoan: '/nidhi/app/lending',
  fundLoanApproval: '/nidhi/app/lending',
  fundLoanLedger: '/nidhi/app/lending',
  settleLoan: '/nidhi/app/lending',
  collectionLoanRepayment: '/nidhi/app/collections',
  reverseEvent: '/nidhi/app/collections',
  chequeClear: '/nidhi/app/teller',
  dayClose: '/nidhi/app/teller',
  dayReopen: '/nidhi/app/teller',
  approvePayoutBatch: '/nidhi/app/deposits',
  confirmPayoutAttempt: '/nidhi/app/deposits',
  recordPayoutOutcome: '/nidhi/app/deposits',
  bankSplitSettle: '/nidhi/app/accounting',
};

export function canonicalJsonHash(value: unknown): string {
  const sortKeys = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return createHash('sha256').update(JSON.stringify(sortKeys(value))).digest('hex');
}

function buildBusinessRef(target: Record<string, unknown>): string {
  const kind = String(target.kind ?? 'workflow');
  const ref =
    target.loanCode ??
    target.memberId ??
    target.memberProfileId ??
    target.accountId ??
    target.applicationId ??
    target.settlementId ??
    target.loanId ??
    target.chequeId ??
    target.batchId ??
    target.attemptId ??
    target.businessDate ??
    target.requestKey ??
    'REQ';
  return `${kind}:${String(ref)}`.slice(0, 128);
}

/**
 * Preview compliance checks and existing workflow state without creating any approval or posting.
 */
export async function previewWorkflow(
  actor: NidhiPolicyActor,
  rawTarget: Record<string, unknown>,
  evidenceArtifactIds: string[] = [],
): Promise<{
  intent: { command: string; subjectRef: string; decisionRef: string };
  compliance: WorkflowComplianceEvaluation;
  activeRequest: {
    id: string;
    stage: string;
    revision: number;
    policyEvidenceId: string | null;
    policyReviewId: string | null;
    policyDecisionId: string | null;
    returnReason: string | null;
    reviewNotes: string | null;
    makerId: string;
    checkerId: string | null;
    expiresAt: string | null;
  } | null;
}> {
  const target = rawTarget as CustomerDecisionTarget;
  const intent = await resolveIntentForTarget(actor, target);
  const compliance = await evaluateWorkflowCompliance(actor, {
    command: intent.command,
    subjectRef: intent.subjectRef,
    targetKind: target.kind,
    targetPayload: rawTarget,
    evidenceArtifactIds,
  });

  const existing = await prisma.nidhiWorkflowRequest.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      operationKind: target.kind,
      subjectRef: intent.subjectRef,
      stage: { notIn: ['CANCELLED', 'EXPIRED'] },
    },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      id: true,
      stage: true,
      revision: true,
      policyEvidenceId: true,
      policyReviewId: true,
      policyDecisionId: true,
      returnReason: true,
      reviewNotes: true,
      makerId: true,
      checkerId: true,
      expiresAt: true,
    },
  });

  return {
    intent: {
      command: intent.command,
      subjectRef: intent.subjectRef,
      decisionRef: intent.decisionRef,
    },
    compliance,
    activeRequest: existing
      ? {
          ...existing,
          expiresAt: existing.expiresAt?.toISOString() ?? null,
        }
      : null,
  };
}

/**
 * Uploads and encrypts a supporting document on the server, returning its server-derived SHA-256 and ID.
 * Ordinary users never compute or type SHA-256 hashes.
 */
export async function attachWorkflowEvidence(
  actor: NidhiPolicyActor,
  input: {
    category: NidhiEvidenceCategory;
    subjectRef: string;
    fileBase64: string;
    mimeType: string;
    requestId?: string;
    legalHold?: boolean;
  },
) {
  const category = z.enum(NIDHI_EVIDENCE_CATEGORIES).parse(input.category);
  const content = Buffer.from(input.fileBase64, 'base64');
  const prepared = await prepareEncryptedEvidence(content, input.mimeType, {
    scope: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      category,
      subjectRef: input.subjectRef,
    },
    uploadedById: actor.userId,
  });
  const revision = `wf-${Date.now()}-${randomUUID().slice(0, 8)}`;

  const stored = await prisma.$transaction(async (tx) => {
    const row = await storeEncryptedEvidenceInTx(
      tx,
      {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: actor.branchId,
        category,
        subjectRef: input.subjectRef,
        revision,
      },
      actor.userId,
      prepared,
      Boolean(input.legalHold),
    );
    const id = 'id' in row && typeof row.id === 'string'
      ? row.id
      : (
          await tx.nidhiEncryptedEvidence.findFirst({
            where: {
              tenantId: actor.tenantId,
              appType: NIDHI_APP_TYPE,
              branchId: actor.branchId,
              category,
              subjectRef: input.subjectRef,
              revision,
            },
            select: { id: true },
          })
        )?.id ?? revision;

    if (input.requestId) {
      const reqRow = await tx.nidhiWorkflowRequest.findFirst({
        where: {
          id: input.requestId,
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: actor.branchId,
        },
        select: { id: true, evidenceArtifactIds: true },
      });
      if (reqRow) {
        const currentIds = Array.isArray(reqRow.evidenceArtifactIds)
          ? reqRow.evidenceArtifactIds.map(String)
          : [];
        if (!currentIds.includes(id)) {
          await tx.nidhiWorkflowRequest.update({
            where: { id: reqRow.id },
            data: { evidenceArtifactIds: [...currentIds, id] },
          });
        }
      }
    }
    return {
      evidenceId: id,
      revision,
      checksumSha256: row.checksumSha256,
      sizeBytes: row.sizeBytes,
      mimeType: row.mimeType,
      scanStatus: 'CLEAN' as const,
    };
  });

  return stored;
}

/**
 * Submits a workflow request for independent checker review.
 * Server derives evidenceRef, evidenceHash, and policy rule outcomes from authoritative facts.
 */
export async function submitWorkflowRequest(
  actor: NidhiPolicyActor,
  input: {
    target: Record<string, unknown>;
    businessRef?: string;
    subjectLabel: string;
    memberName?: string;
    amount?: string | number | null;
    reason: string;
    evidenceArtifactIds?: string[];
    idempotencyKey?: string;
    requestId?: string;
    quoteSnapshot?: Record<string, unknown> | null;
  },
) {
  await prisma.$transaction((tx) => assertSandboxPolicyAuthority(tx, actor, 'make'));

  const target = input.target as CustomerDecisionTarget;
  const intent = await resolveIntentForTarget(actor, target);
  const payloadHash = canonicalJsonHash(target);
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };

  if (input.idempotencyKey) {
    const existingByKey = await prisma.nidhiWorkflowRequest.findFirst({
      where: { ...scope, idempotencyKey: input.idempotencyKey },
    });
    if (existingByKey) {
      if (existingByKey.payloadHash !== payloadHash) {
        throw new Error('NIDHI_WORKFLOW_IDEMPOTENCY_CONFLICT');
      }
      return {
        id: existingByKey.id,
        stage: existingByKey.stage,
        revision: existingByKey.revision,
        policyEvidenceId: existingByKey.policyEvidenceId,
        policyDecisionId: existingByKey.policyDecisionId,
        idempotentReplay: true,
      };
    }
  }

  const evidenceIds = input.evidenceArtifactIds ?? [];
  const compliance = await evaluateWorkflowCompliance(actor, {
    command: intent.command,
    subjectRef: intent.subjectRef,
    targetKind: target.kind,
    targetPayload: input.target,
    evidenceArtifactIds: evidenceIds,
  });

  if (compliance.summary.hardBlocked) {
    throw new Error('NIDHI_WORKFLOW_COMPLIANCE_BLOCKED');
  }

  // Derive canonical server-side evidenceHash from uploaded encrypted artifacts or canonical payload digest
  let evidenceRef = `WF-${target.kind}-${intent.subjectRef}`.slice(0, 128);
  let evidenceHash = payloadHash;
  if (evidenceIds.length > 0) {
    const artifacts = await prisma.nidhiEncryptedEvidence.findMany({
      where: { ...scope, id: { in: evidenceIds } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, checksumSha256: true },
    });
    if (artifacts.length !== evidenceIds.length) {
      throw new Error('NIDHI_WORKFLOW_EVIDENCE_NOT_FOUND');
    }
    evidenceRef = `EVID-${artifacts[0].id}`.slice(0, 128);
    evidenceHash = artifacts.length === 1
      ? artifacts[0].checksumSha256
      : canonicalJsonHash(artifacts.map((a) => a.checksumSha256));
  }

  // Submit policy evidence using canonical customerPolicyDecision service
  const policyProposal = await submitCustomerPolicyEvidence(actor, {
    target,
    evidenceRef,
    evidenceHash,
    reason: input.reason.trim().length >= 8 ? input.reason.trim() : `Workflow submission: ${input.subjectLabel}`.slice(0, 500),
    ruleOutcomes: compliance.summary.ruleOutcomes,
  });

  const correlationId = randomUUID();
  const businessRef = input.businessRef?.trim() || buildBusinessRef(input.target);
  const numericAmount = input.amount !== undefined && input.amount !== null && String(input.amount).trim() !== ''
    ? new Prisma.Decimal(String(input.amount))
    : null;

  const saved = await prisma.$transaction(async (tx) => {
    const existing = input.requestId
      ? await tx.nidhiWorkflowRequest.findFirst({ where: { id: input.requestId, ...scope } })
      : await tx.nidhiWorkflowRequest.findFirst({
          where: {
            ...scope,
            operationKind: target.kind,
            subjectRef: intent.subjectRef,
            stage: { in: ['DRAFT', 'RETURNED'] },
          },
          orderBy: { updatedAt: 'desc' },
        });

    const nextRevision = existing ? existing.revision + 1 : 1;
    const record = existing
      ? await tx.nidhiWorkflowRequest.update({
          where: { id: existing.id },
          data: {
            businessRef,
            subjectLabel: input.subjectLabel.slice(0, 191),
            memberName: input.memberName?.slice(0, 191) ?? existing.memberName,
            amount: numericAmount,
            stage: 'SUBMITTED',
            revision: nextRevision,
            idempotencyKey: input.idempotencyKey ?? existing.idempotencyKey,
            payloadHash,
            payloadJson: input.target as Prisma.InputJsonValue,
            checksJson: compliance.checks as unknown as Prisma.InputJsonValue,
            quoteJson: (input.quoteSnapshot ?? null) as Prisma.InputJsonValue,
            policyVersionId: compliance.policyVersionId,
            evidenceArtifactIds: evidenceIds as Prisma.InputJsonValue,
            policyEvidenceId: policyProposal.id,
            policyReviewId: null,
            policyDecisionId: null,
            checkerId: null,
            returnReason: null,
            reviewNotes: null,
            remediationPath: WORKSPACE_ROUTE_BY_TARGET[target.kind] ?? '/nidhi/app/approvals',
            expiresAt: new Date(policyProposal.expiresAt),
            submittedAt: new Date(),
            reviewedAt: null,
          },
        })
      : await tx.nidhiWorkflowRequest.create({
          data: {
            ...scope,
            operationKind: target.kind,
            businessRef,
            subjectRef: intent.subjectRef,
            subjectLabel: input.subjectLabel.slice(0, 191),
            memberName: input.memberName?.slice(0, 191) ?? null,
            amount: numericAmount,
            stage: 'SUBMITTED',
            executionStatus: 'NOT_STARTED',
            revision: 1,
            idempotencyKey: input.idempotencyKey ?? null,
            payloadHash,
            payloadJson: input.target as Prisma.InputJsonValue,
            checksJson: compliance.checks as unknown as Prisma.InputJsonValue,
            quoteJson: (input.quoteSnapshot ?? null) as Prisma.InputJsonValue,
            policyVersionId: compliance.policyVersionId,
            evidenceArtifactIds: evidenceIds as Prisma.InputJsonValue,
            policyEvidenceId: policyProposal.id,
            makerId: actor.userId,
            remediationPath: WORKSPACE_ROUTE_BY_TARGET[target.kind] ?? '/nidhi/app/approvals',
            correlationId,
            expiresAt: new Date(policyProposal.expiresAt),
            submittedAt: new Date(),
          },
        });

    await tx.nidhiWorkflowRevision.create({
      data: {
        requestId: record.id,
        ...scope,
        revision: record.revision,
        eventType: 'SUBMITTED',
        actorId: actor.userId,
        actorRole: actor.role,
        payloadHash,
        snapshotJson: {
          policyEvidenceId: policyProposal.id,
          evidenceHash,
          checksCount: compliance.checks.length,
        },
        notes: input.reason.slice(0, 500),
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_workflow_submitted',
        entityType: 'nidhi_workflow_request',
        entityId: record.id,
        newValue: JSON.stringify({
          operationKind: target.kind,
          businessRef,
          revision: record.revision,
          policyEvidenceId: policyProposal.id,
        }),
      },
    });

    return record;
  });

  return {
    id: saved.id,
    stage: saved.stage,
    revision: saved.revision,
    policyEvidenceId: saved.policyEvidenceId,
    policyDecisionId: saved.policyDecisionId,
    expiresAt: saved.expiresAt?.toISOString() ?? null,
    idempotentReplay: false,
  };
}

/**
 * Independent Checker review of a submitted workflow request.
 * Enforces separation of duties (checkerId !== makerId) and optimistic revision check.
 */
export async function reviewWorkflowRequest(
  actor: NidhiPolicyActor,
  input: {
    requestId: string;
    expectedRevision: number;
    action: 'APPROVE' | 'RETURN' | 'REJECT';
    notes: string;
  },
) {
  await prisma.$transaction((tx) => assertSandboxPolicyAuthority(tx, actor, 'check'));

  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };
  const request = await prisma.nidhiWorkflowRequest.findFirst({
    where: { id: input.requestId, ...scope },
  });
  if (!request) throw new Error('NIDHI_WORKFLOW_NOT_FOUND');
  if (request.revision !== input.expectedRevision) throw new Error('NIDHI_WORKFLOW_REVISION_CONFLICT');
  if (request.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
  if (!['SUBMITTED', 'IN_REVIEW'].includes(request.stage)) {
    throw new Error('NIDHI_WORKFLOW_INVALID_STAGE');
  }

  const notes = input.notes.trim();
  if (notes.length < 8) throw new Error('NIDHI_REVIEW_NOTES_REQUIRED');

  let reviewResult: { id: string; review: 'VERIFIED' | 'REJECTED' } | null = null;
  if (request.policyEvidenceId) {
    reviewResult = await verifyCustomerPolicyEvidence(
      actor,
      request.policyEvidenceId,
      input.action === 'APPROVE' ? 'VERIFIED' : 'REJECTED',
      notes,
    );
  }

  const nextStage: WorkflowStage =
    input.action === 'APPROVE'
      ? 'READY_TO_FINALIZE'
      : input.action === 'RETURN'
        ? 'RETURNED'
        : 'REJECTED';

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.nidhiWorkflowRequest.update({
      where: { id: request.id },
      data: {
        stage: nextStage,
        checkerId: actor.userId,
        policyReviewId: reviewResult?.id ?? request.policyReviewId,
        returnReason: input.action === 'RETURN' ? notes : null,
        reviewNotes: notes,
        reviewedAt: new Date(),
      },
    });

    await tx.nidhiWorkflowRevision.create({
      data: {
        requestId: row.id,
        ...scope,
        revision: row.revision,
        eventType: nextStage,
        actorId: actor.userId,
        actorRole: actor.role,
        payloadHash: row.payloadHash,
        snapshotJson: {
          action: input.action,
          policyReviewId: reviewResult?.id ?? null,
        },
        notes: notes.slice(0, 500),
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: `nidhi_workflow_${input.action.toLowerCase()}`,
        entityType: 'nidhi_workflow_request',
        entityId: row.id,
        newValue: JSON.stringify({
          revision: row.revision,
          stage: nextStage,
          policyReviewId: reviewResult?.id ?? null,
        }),
      },
    });

    return row;
  });

  return {
    id: updated.id,
    stage: updated.stage,
    revision: updated.revision,
    policyReviewId: updated.policyReviewId,
  };
}

/**
 * Finalizes the Maker-owned policy decision internally from a Checker-verified workflow request,
 * eliminating manual copying of evidenceId and decisionId.
 */
export async function finalizeWorkflowDecision(
  actor: NidhiPolicyActor,
  input: { requestId: string },
) {
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };
  const request = await prisma.nidhiWorkflowRequest.findFirst({
    where: { id: input.requestId, ...scope },
  });
  if (!request) throw new Error('NIDHI_WORKFLOW_NOT_FOUND');

  if (request.policyDecisionId) {
    return {
      requestId: request.id,
      decisionId: request.policyDecisionId,
      stage: request.stage,
    };
  }

  if (request.stage !== 'READY_TO_FINALIZE' || !request.policyEvidenceId) {
    throw new Error('NIDHI_CUSTOMER_EVIDENCE_REQUIRED');
  }

  const decision = await recordCustomerPolicyDecision(
    actor,
    request.policyEvidenceId,
    request.payloadJson as Record<string, unknown>,
  );

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.nidhiWorkflowRequest.update({
      where: { id: request.id },
      data: {
        stage: 'AUTHORIZED',
        policyDecisionId: decision.id,
      },
    });
    await tx.nidhiWorkflowRevision.create({
      data: {
        requestId: row.id,
        ...scope,
        revision: row.revision,
        eventType: 'AUTHORIZED',
        actorId: actor.userId,
        actorRole: actor.role,
        payloadHash: row.payloadHash,
        snapshotJson: {
          policyDecisionId: decision.id,
          evaluationStatus: decision.evaluationStatus,
        },
      },
    });
    return row;
  });

  return {
    requestId: updated.id,
    decisionId: decision.id,
    stage: updated.stage,
    evaluationStatus: decision.evaluationStatus,
  };
}

/**
 * Resolves a valid `policyDecisionId` either from an explicit ID or from an authorized NidhiWorkflowRequest.
 */
export async function resolveOrFinalizeDecisionId(
  actor: NidhiPolicyActor,
  input: {
    policyDecisionId?: string;
    workflowRequestId?: string;
  },
): Promise<string> {
  if (input.policyDecisionId?.trim()) {
    return input.policyDecisionId.trim();
  }
  if (input.workflowRequestId?.trim()) {
    const finalized = await finalizeWorkflowDecision(actor, { requestId: input.workflowRequestId.trim() });
    return finalized.decisionId;
  }
  throw new Error('NIDHI_CUSTOMER_EVIDENCE_REQUIRED');
}

/**
 * Resolves a server-verified SHA-256 evidence hash from an uploaded encrypted evidence artifact,
 * an explicit API-supplied hash, or a canonical server payload digest.
 */
export async function resolveServerEvidenceHash(
  actor: Pick<NidhiPolicyActor, 'tenantId' | 'branchId'>,
  input: {
    evidenceHash?: string | null;
    evidenceArtifactId?: string | null;
    fallbackPayload: unknown;
  },
): Promise<string> {
  if (input.evidenceArtifactId?.trim()) {
    const artifact = await prisma.nidhiEncryptedEvidence.findFirst({
      where: {
        id: input.evidenceArtifactId.trim(),
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: actor.branchId,
      },
      select: { checksumSha256: true },
    });
    if (!artifact) throw new Error('NIDHI_WORKFLOW_EVIDENCE_NOT_FOUND');
    return artifact.checksumSha256;
  }
  if (input.evidenceHash?.trim() && /^[a-f0-9]{64}$/i.test(input.evidenceHash.trim())) {
    return input.evidenceHash.trim().toLowerCase();
  }
  return canonicalJsonHash(input.fallbackPayload);
}

/**
 * Resolves an unconsumed policy decision ID for a domain execution command from an explicit ID,
 * a linked workflow request, or the latest authorized workflow / unconsumed decision for the subject.
 */
export async function resolveDecisionIdForOperation(
  actor: NidhiPolicyActor,
  input: {
    decisionId?: string | null;
    workflowRequestId?: string | null;
    operationKind?: string;
    subjectRef?: string;
  },
): Promise<string> {
  if (input.decisionId?.trim()) {
    return input.decisionId.trim();
  }
  if (input.workflowRequestId?.trim()) {
    const finalized = await finalizeWorkflowDecision(actor, { requestId: input.workflowRequestId.trim() });
    return finalized.decisionId;
  }
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };
  if (input.operationKind && input.subjectRef) {
    const wf = await prisma.nidhiWorkflowRequest.findFirst({
      where: {
        ...scope,
        operationKind: input.operationKind,
        subjectRef: input.subjectRef,
        stage: { in: ['READY_TO_FINALIZE', 'AUTHORIZED'] },
      },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, policyDecisionId: true, stage: true },
    });
    if (wf?.policyDecisionId) return wf.policyDecisionId;
    if (wf && wf.stage === 'READY_TO_FINALIZE') {
      const finalized = await finalizeWorkflowDecision(actor, { requestId: wf.id });
      return finalized.decisionId;
    }
  }
  throw new Error('NIDHI_CUSTOMER_EVIDENCE_REQUIRED');
}

export async function markWorkflowExecuted(
  actor: NidhiPolicyActor,
  input: {
    requestId: string;
    financialEventId?: string | null;
    executionStatus?: WorkflowExecutionStatus;
  },
) {
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };
  const request = await prisma.nidhiWorkflowRequest.findFirst({
    where: { id: input.requestId, ...scope },
  });
  if (!request) return null;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.nidhiWorkflowRequest.update({
      where: { id: request.id },
      data: {
        stage: 'EXECUTED',
        executionStatus: input.executionStatus ?? 'POSTED',
        financialEventId: input.financialEventId ?? request.financialEventId,
        executedAt: new Date(),
      },
    });
    await tx.nidhiWorkflowRevision.create({
      data: {
        requestId: updated.id,
        ...scope,
        revision: updated.revision,
        eventType: 'EXECUTED',
        actorId: actor.userId,
        actorRole: actor.role,
        payloadHash: updated.payloadHash,
        snapshotJson: {
          financialEventId: updated.financialEventId,
          executionStatus: updated.executionStatus,
        },
      },
    });
    return updated;
  });
}

/**
 * Unified Approvals & Exceptions Inbox projection across NidhiWorkflowRequest and ApprovalRequest.
 */
export async function getUnifiedApprovalsInbox(
  actor: NidhiPolicyActor,
  filters: {
    tab?: string;
    search?: string;
    branchId?: string;
    operationKind?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: filters.branchId ?? actor.branchId,
  };
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 20));
  const q = filters.search?.trim().toLowerCase() ?? '';

  const [workflows, approvals] = await Promise.all([
    prisma.nidhiWorkflowRequest.findMany({
      where: scope,
      orderBy: [{ updatedAt: 'desc' }],
      take: 200,
    }),
    prisma.approvalRequest.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        requestedBy: { branchId: scope.branchId },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
      include: {
        requestedBy: { select: { id: true, name: true, username: true } },
        reviewedBy: { select: { id: true, name: true, username: true } },
      },
    }),
  ]);

  const userIds = Array.from(
    new Set(
      workflows.flatMap((w) => [w.makerId, w.checkerId, w.assignedToId].filter((id): id is string => Boolean(id))),
    ),
  );
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds }, tenantId: actor.tenantId },
        select: { id: true, name: true, username: true },
      })
    : [];
  const userNameById = new Map(users.map((u) => [u.id, u.name || u.username]));

  type InboxRow = {
    source: 'WORKFLOW' | 'APPROVAL_REQUEST';
    id: string;
    operationKind: string;
    businessRef: string;
    subjectLabel: string;
    memberName: string | null;
    amount: string | null;
    currency: string;
    stage: string;
    executionStatus: string;
    revision: number;
    makerId: string;
    makerName: string;
    checkerId: string | null;
    checkerName: string | null;
    assignedToName: string | null;
    canReview: boolean;
    canFinalize: boolean;
    returnReason: string | null;
    reviewNotes: string | null;
    remediationPath: string;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
  };

  const rows: InboxRow[] = [
    ...workflows.map((w) => ({
      source: 'WORKFLOW' as const,
      id: w.id,
      operationKind: w.operationKind,
      businessRef: w.businessRef,
      subjectLabel: w.subjectLabel,
      memberName: w.memberName,
      amount: w.amount ? w.amount.toString() : null,
      currency: w.currency,
      stage: w.stage,
      executionStatus: w.executionStatus,
      revision: w.revision,
      makerId: w.makerId,
      makerName: userNameById.get(w.makerId) ?? w.makerId,
      checkerId: w.checkerId,
      checkerName: w.checkerId ? (userNameById.get(w.checkerId) ?? w.checkerId) : null,
      assignedToName: w.assignedToId ? (userNameById.get(w.assignedToId) ?? w.assignedToId) : null,
      canReview: ['SUBMITTED', 'IN_REVIEW'].includes(w.stage) && w.makerId !== actor.userId,
      canFinalize: w.stage === 'READY_TO_FINALIZE' && w.makerId === actor.userId,
      returnReason: w.returnReason,
      reviewNotes: w.reviewNotes,
      remediationPath: w.remediationPath ?? WORKSPACE_ROUTE_BY_TARGET[w.operationKind] ?? '/nidhi/app/approvals',
      expiresAt: w.expiresAt?.toISOString() ?? null,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
    })),
    ...approvals.map((a) => ({
      source: 'APPROVAL_REQUEST' as const,
      id: a.id,
      operationKind: a.requestType,
      businessRef: a.entityId,
      subjectLabel: `${a.requestType} · ${a.entityId}`,
      memberName: null,
      amount: null,
      currency: 'INR',
      stage: a.status.toUpperCase(),
      executionStatus: a.status === 'approved' ? 'POSTED' : 'NOT_STARTED',
      revision: 1,
      makerId: a.requestedById,
      makerName: a.requestedBy.name || a.requestedBy.username,
      checkerId: a.reviewedById,
      checkerName: a.reviewedBy ? (a.reviewedBy.name || a.reviewedBy.username) : null,
      assignedToName: a.nidhiAssigneeId ? (userNameById.get(a.nidhiAssigneeId) ?? a.nidhiAssigneeId) : null,
      canReview: a.status === 'pending' && a.requestedById !== actor.userId && a.nidhiAssigneeId !== actor.userId,
      canFinalize: false,
      returnReason: a.reason,
      reviewNotes: a.reviewNotes,
      remediationPath: '/nidhi/app/approvals',
      expiresAt: null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.createdAt.toISOString(),
    })),
  ];

  const filtered = rows.filter((r) => {
    if (filters.operationKind && r.operationKind !== filters.operationKind) return false;
    if (filters.tab === 'MY_TASKS') {
      if (r.makerId !== actor.userId && !r.canReview) return false;
    } else if (filters.tab === 'AWAITING_REVIEW') {
      if (!['SUBMITTED', 'IN_REVIEW', 'PENDING'].includes(r.stage)) return false;
    } else if (filters.tab === 'RETURNED') {
      if (r.stage !== 'RETURNED' || r.makerId !== actor.userId) return false;
    } else if (filters.tab === 'AUTHORIZED') {
      if (!['READY_TO_FINALIZE', 'AUTHORIZED'].includes(r.stage)) return false;
    } else if (filters.tab === 'COMPLETED') {
      if (!['EXECUTED', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(r.stage)) return false;
    } else if (filters.tab === 'EXCEPTIONS') {
      if (!r.operationKind.includes('exception')) return false;
    }
    if (!q) return true;
    return (
      r.businessRef.toLowerCase().includes(q) ||
      r.subjectLabel.toLowerCase().includes(q) ||
      (r.memberName?.toLowerCase().includes(q) ?? false) ||
      r.makerName.toLowerCase().includes(q) ||
      r.operationKind.toLowerCase().includes(q)
    );
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  return {
    total,
    page,
    pageSize,
    items: filtered.slice(start, start + pageSize),
    counts: {
      all: rows.length,
      awaitingReview: rows.filter((r) => ['SUBMITTED', 'IN_REVIEW', 'PENDING'].includes(r.stage)).length,
      returned: rows.filter((r) => r.stage === 'RETURNED').length,
      authorized: rows.filter((r) => ['READY_TO_FINALIZE', 'AUTHORIZED'].includes(r.stage)).length,
      completed: rows.filter((r) => ['EXECUTED', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(r.stage)).length,
      exceptions: rows.filter((r) => r.operationKind.includes('exception')).length,
    },
  };
}

export async function getWorkflowRequestDetail(actor: NidhiPolicyActor, requestId: string) {
  const scope = {
    tenantId: actor.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: actor.branchId,
  };
  const request = await prisma.nidhiWorkflowRequest.findFirst({
    where: { id: requestId, ...scope },
    include: {
      revisions: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!request) return null;

  const evidenceIds = Array.isArray(request.evidenceArtifactIds)
    ? request.evidenceArtifactIds.map(String)
    : [];
  const artifacts = evidenceIds.length
    ? await prisma.nidhiEncryptedEvidence.findMany({
        where: { ...scope, id: { in: evidenceIds } },
        select: {
          id: true,
          category: true,
          subjectRef: true,
          revision: true,
          mimeType: true,
          sizeBytes: true,
          checksumSha256: true,
          legalHold: true,
          createdAt: true,
        },
      })
    : [];

  return {
    ...request,
    amount: request.amount?.toString() ?? null,
    expiresAt: request.expiresAt?.toISOString() ?? null,
    submittedAt: request.submittedAt?.toISOString() ?? null,
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
    executedAt: request.executedAt?.toISOString() ?? null,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    revisions: request.revisions.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    artifacts: artifacts.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
