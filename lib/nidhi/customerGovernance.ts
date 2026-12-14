import 'server-only';

import { z } from 'zod';
import prisma from '@/lib/db';
import { computeCanonicalPayloadHash, findScopedNidhiReviewSubject, getNidhiOperationalQueueCounts, nidhiReviewRequestScope } from '@/lib/nidhi/approvals';
import { envReviewerRole, resolveNidhiStaffAuthoritiesInTx } from '@/lib/nidhi/authority';
import { listCustomerPolicyDecisions, listCustomerPolicyEvidence } from '@/lib/nidhi/customerPolicyDecision';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { listRecoveryAndExportData } from '@/lib/nidhi/recoveryLifecycle';
import { STARTER_STATUTORY_CLAUSES } from '@/lib/nidhi/regulatory/clauseCatalogue';
import { getSourceCompletenessReport } from '@/lib/nidhi/regulatory/sourceLibrary';
import { classifyRegulatoryUrlDefect, REGULATORY_SOURCE_INVENTORY } from '@/lib/nidhi/regulatorySourceCatalogue';
import { buildAuthoritativeEntityComplianceSnapshot, NIDHI_REPORT_CATALOGUE } from '@/lib/nidhi/reports';

export type GovernanceScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

const currentRegisterCodes = new Set([
  'MEMBER_REGISTER', 'SHARE_ALLOTMENT_AND_TRANSFER', 'DIVIDEND_REGISTER',
  'FD_RD_DEPOSIT_LEDGER', 'RD_ARREARS_AGEING', 'PRODUCT_VERSION_USAGE',
  'GOLD_CUSTODY_AND_VALUATION', 'NPA_AND_PROVISIONING',
  'TELLER_DAYBOOK_AND_HANDOVER',
]);

export function isCurrentNidhiRegister(code: string) {
  return currentRegisterCodes.has(code);
}

export async function getNidhiCustomerReportAuthority(actor: GovernanceScopeActor) {
  const { reviewerRole, activeGrants } = await resolveNidhiStaffAuthoritiesInTx(prisma, actor);
  return {
    branch: reviewerRole !== null,
    company: actor.role === 'superadmin' && reviewerRole === 'checker' &&
      (envReviewerRole(actor.userId) === 'checker' ||
        activeGrants.some((grant) => grant.role === 'checker' && grant.branchId === '*')),
  };
}

export function getNidhiCustomerReportDate(value: unknown, businessDate: string) {
  if (value == null) return businessDate;
  const date = z.iso.date().safeParse(value);
  return date.success && date.data <= businessDate ? date.data : null;
}

export async function getNidhiCustomerApprovalsData(actor: GovernanceScopeActor, reviewer: 'maker' | 'checker' | null, pageIds?: string[]) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const [queues, requests] = await Promise.all([
    getNidhiOperationalQueueCounts(scope),
    !reviewer ? [] : prisma.approvalRequest.findMany({
      where: {
        ...nidhiReviewRequestScope(scope),
        ...(pageIds ? { id: { in: pageIds } } : {}),
        ...(reviewer === 'maker' ? {
          OR: [{ requestedById: actor.userId }, { nidhiAssigneeId: actor.userId, status: 'pending' }],
        } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        requestType: true,
        entityType: true,
        entityId: true,
        status: true,
        reason: true,
        reviewNotes: true,
        requestedById: true,
        nidhiAssigneeId: true,
        createdAt: true,
        reviewedAt: true,
        requestedBy: { select: { username: true } },
        nidhiAssignee: { select: { username: true, tenantId: true, appType: true, branchId: true } },
        reviewedBy: { select: { username: true } },
      },
    }),
  ]);

  const visible = await Promise.all(requests.map(async (request) => {
    const subject = await findScopedNidhiReviewSubject(prisma, scope, request);
    if (!subject) return null;
    const payloadHash = computeCanonicalPayloadHash({
      entityType: request.entityType,
      entityId: request.entityId,
      requestType: request.requestType,
      requestedById: request.requestedById,
      reason: request.reason ?? '',
    });
    return {
      id: request.id,
      requestType: request.requestType,
      entityType: request.entityType,
      subject: 'loanCode' in subject ? subject.loanCode : subject.chequeNumber,
      payloadHash,
      status: request.status,
      reason: request.reason,
      reviewNotes: request.reviewNotes,
      requestedBy: request.requestedBy.username,
      assignedTo: request.nidhiAssignee?.tenantId === scope.tenantId &&
        request.nidhiAssignee.appType === scope.appType && request.nidhiAssignee.branchId === scope.branchId
        ? request.nidhiAssignee.username : null,
      reviewedBy: request.reviewedBy?.username ?? null,
      createdAt: request.createdAt.toISOString(),
      reviewedAt: request.reviewedAt?.toISOString() ?? null,
      canReview: reviewer === 'checker' && request.status === 'pending' &&
        request.requestedById !== actor.userId && request.nidhiAssigneeId !== actor.userId,
    };
  }));

  return {
    queues,
    requests: visible.filter((request) => request !== null),
  };
}

export async function getNidhiCustomerComplianceData(
  actor: GovernanceScopeActor,
  businessDate: string,
  reviewerRole: 'maker' | 'checker' | null,
) {
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const reportAuthority = await getNidhiCustomerReportAuthority(actor);
  const canReviewStatutoryInputs = reportAuthority.company;
  const [policyVersions, statutoryInputs, policyDecisions, policyEvidence, shareTermsList, depositLimitsList, docTemplates, encryptedDocs] = await Promise.all([
    prisma.nidhiPolicyVersion.findMany({
      where: tenantScope,
      orderBy: [{ appliesFrom: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        approval: { select: { approvedAt: true, checkerId: true, checkerBranchId: true, signedEvidenceHash: true } },
        lendingTerms: {
          select: {
            id: true,
            collateralClass: true,
            maxLtvPct: true,
            maxTenureMonths: true,
            maxRateSpreadPct: true,
            memberExposureCap: true,
            maxValuationAgeDays: true,
            maxRescheduleShiftDays: true,
            requireFirstNamedJointHolder: true,
            approvedAt: true,
          },
        },
      },
    }),
    !reportAuthority.company && reviewerRole !== 'maker' ? [] : prisma.nidhiStatutoryInput.findMany({
      where: { ...tenantScope, ...(!reportAuthority.company ? { makerId: actor.userId } : {}) },
      orderBy: { asOfDate: 'desc' },
      take: 25,
    }),
    listCustomerPolicyDecisions(actor),
    listCustomerPolicyEvidence(actor, reviewerRole),
    prisma.nidhiShareTerms.findMany({
      where: { ...tenantScope, branchId: actor.branchId },
      select: {
        id: true, policyVersionId: true, nominalValue: true, minimumFdShares: true,
        minimumRdShares: true, minimumAge: true, approvedAt: true,
      },
    }),
    prisma.nidhiDepositLimits.findMany({
      where: tenantScope,
      select: {
        id: true, policyVersionId: true, minimumFdMonths: true, minimumRdMonths: true,
        maximumMonths: true, maximumRate: true, maximumDepositLiability: true, approvedAt: true,
      },
    }),
    prisma.appSetting.findMany({
      where: { tenantId: actor.tenantId, group: 'nidhi_doc_template' },
      take: 50,
    }),
    prisma.nidhiEncryptedEvidence.findMany({
      where: { ...tenantScope, branchId: actor.branchId, category: { in: ['DOCUMENT', 'POLICY'] } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, category: true, subjectRef: true, revision: true, checksumSha256: true, createdAt: true },
    }),
  ]);

  const versionIds = policyVersions.map((p) => p.id);
  const policyAuditLogs = versionIds.length > 0 ? await prisma.auditLog.findMany({
    where: {
      tenantId: actor.tenantId,
      entityType: 'nidhi_policy_version',
      entityId: { in: versionIds },
      action: { in: ['nidhi_policy_version_proposed', 'nidhi_policy_version_approved', 'nidhi_policy_version_rejected'] },
    },
    orderBy: { createdAt: 'asc' },
    select: { entityId: true, userId: true, action: true, newValue: true, createdAt: true },
  }) : [];

  const policyUserIds = Array.from(new Set([
    ...policyVersions.map((p) => p.makerId),
    ...policyVersions.map((p) => p.approval?.checkerId).filter((v): v is string => Boolean(v)),
    ...statutoryInputs.map((s) => s.makerId),
    ...statutoryInputs.map((s) => s.checkerId).filter((v): v is string => Boolean(v)),
    ...policyAuditLogs.map((l) => l.userId).filter((v): v is string => Boolean(v)),
  ]));
  const policyUsers = policyUserIds.length > 0 ? await prisma.user.findMany({
    where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, id: { in: policyUserIds } },
    select: { id: true, name: true, username: true },
  }) : [];
  const policyUserMap = new Map(policyUsers.map((u) => [u.id, u.name || u.username]));
  const shareTermsByVersion = new Map(shareTermsList.map((s) => [s.policyVersionId, s]));
  const depositLimitsByVersion = new Map(depositLimitsList.map((d) => [d.policyVersionId, d]));
  const parsedDocTemplates = docTemplates.flatMap((row) => {
    try {
      const val = JSON.parse(row.value) as { templateCode?: string; version?: number; title?: string; status?: string };
      return val.templateCode ? [{
        templateCode: val.templateCode,
        version: val.version ?? 1,
        title: val.title ?? val.templateCode,
        status: val.status ?? 'DRAFT',
      }] : [];
    } catch { return []; }
  });

  let snapshot: Awaited<ReturnType<typeof buildAuthoritativeEntityComplianceSnapshot>> | null = null;
  if (canReviewStatutoryInputs) {
    try {
      snapshot = await buildAuthoritativeEntityComplianceSnapshot(actor, businessDate);
    } catch {
      snapshot = null;
    }
  }

  const recoveryAndExports = await listRecoveryAndExportData(actor.tenantId);
  const [
    sourceCompleteness,
    sourceArtifacts,
    regulatoryBundles,
    clauseRevisions,
    applicabilityProfiles,
    provenanceAnnotations,
    evaluationSnapshots,
    legacyRepairRow,
    govRows,
  ] = await Promise.all([
    getSourceCompletenessReport({ tenantId: actor.tenantId }, prisma),
    prisma.nidhiRegulatorySourceArtifact.findMany({
      where: tenantScope,
      orderBy: [{ sourceCode: 'asc' }, { revision: 'desc' }],
      select: {
        id: true,
        sourceCode: true,
        revision: true,
        title: true,
        issuer: true,
        notificationNumber: true,
        language: true,
        sourceClass: true,
        notificationDate: true,
        publicationDate: true,
        commencementDate: true,
        originalUrl: true,
        finalUrl: true,
        httpStatus: true,
        retrievedAt: true,
        contentType: true,
        byteLength: true,
        checksumSha256: true,
        pageCount: true,
        verifiedPagesJson: true,
        verificationState: true,
        reviewState: true,
        reviewerRole: true,
        reviewedAt: true,
        reviewNotes: true,
      },
    }),
    prisma.nidhiRegulatoryBundle.findMany({
      where: tenantScope,
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
      take: 20,
    }),
    prisma.nidhiStatutoryClauseRevision.findMany({
      where: tenantScope,
      orderBy: [{ clauseCode: 'asc' }, { revision: 'desc' }],
      take: 150,
    }),
    prisma.nidhiCompanyApplicabilityProfile.findMany({
      where: tenantScope,
      orderBy: [{ revision: 'desc' }],
      take: 25,
    }),
    prisma.nidhiProvenanceAnnotation.findMany({
      where: tenantScope,
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
    }),
    prisma.nidhiComplianceEvaluationSnapshot.findMany({
      where: { ...tenantScope, branchId: actor.branchId },
      orderBy: [{ evaluatedAt: 'desc' }],
      take: 40,
      select: {
        id: true,
        command: true,
        stage: true,
        subjectRef: true,
        policyDecisionId: true,
        workflowRequestId: true,
        overallDisposition: true,
        bundleId: true,
        applicabilityProfileId: true,
        factsDigest: true,
        evaluatedAt: true,
        isHistoricalLegacy: true,
      },
    }),
    prisma.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: 'nidhi_synthetic_fixture_repairs' } },
      select: { value: true },
    }),
    prisma.appSetting.findMany({
      where: {
        tenantId: actor.tenantId,
        group: {
          in: [
            'nidhi_reg_catalogue',
            'nidhi_access_reviews',
            'nidhi_security_incidents',
            'nidhi_member_requests',
            'nidhi_member_grievances',
            'nidhi_grievance_tickets',
          ],
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
  ]);
  const annotationsByPolicyId = new Map<string, typeof provenanceAnnotations>();
  for (const ann of provenanceAnnotations) {
    if (ann.targetTable === 'nidhi_policy_versions') {
      const arr = annotationsByPolicyId.get(ann.targetRecordId) ?? [];
      arr.push(ann);
      annotationsByPolicyId.set(ann.targetRecordId, arr);
    }
  }
  const legacyRepairsParsed = (() => {
    try {
      return legacyRepairRow?.value ? (JSON.parse(legacyRepairRow.value) as Record<string, Record<string, unknown>>) : {};
    } catch {
      return {};
    }
  })();
  const parseGroup = <T,>(group: string): T[] =>
    govRows.filter((r) => r.group === group).flatMap((r) => {
      try { return [JSON.parse(r.value) as T]; } catch { return []; }
    });

  return {
    recoveryAndExports,
    governanceOps: {
      catalogues: parseGroup<{ versionCode: string; rulesCount: number; sourceCitation: string; evidenceHash: string; status: string }>('nidhi_reg_catalogue'),
      accessReviews: parseGroup<{ reviewRef: string; usersReviewed: number; status: string; notes: string }>('nidhi_access_reviews'),
      incidents: parseGroup<{ incidentRef: string; severity: string; summary: string; status: string }>('nidhi_security_incidents'),
      memberRequests: parseGroup<{ requestId: string; memberProfileId: string; kind: string; details: string; status: string }>('nidhi_member_requests'),
      memberGrievances: parseGroup<{ caseId: string; memberProfileId: string; category: string; description: string; status: string }>('nidhi_member_grievances'),
      staffGrievances: parseGroup<{ ticketRef: string; subject: string; severity: string; status: string }>('nidhi_grievance_tickets'),
    },
    policyVersions: policyVersions.map((p) => {
      const now = new Date();
      const logsForVersion = policyAuditLogs.filter((l) => l.entityId === p.id);
      const rejectionLog = logsForVersion.find((l) => l.action === 'nidhi_policy_version_rejected');
      let rejection: { checker: string | null; reason: string; rejectedAt: string } | null = null;
      if (rejectionLog) {
        try {
          const parsed = JSON.parse(rejectionLog.newValue ?? '{}') as { reason?: string; rejectedAt?: string; checkerId?: string };
          rejection = {
            checker: policyUserMap.get(rejectionLog.userId ?? parsed.checkerId ?? '') ?? rejectionLog.userId ?? null,
            reason: parsed.reason ?? '',
            rejectedAt: (parsed.rejectedAt ?? rejectionLog.createdAt.toISOString()).slice(0, 10),
          };
        } catch {
          rejection = {
            checker: policyUserMap.get(rejectionLog.userId ?? '') ?? null,
            reason: '',
            rejectedAt: rejectionLog.createdAt.toISOString().slice(0, 10),
          };
        }
      }
      const isExpired = p.appliesUntil <= now;
      const isApproved = Boolean(p.approval);
      const isRejected = Boolean(rejection);
      const status: 'PENDING' | 'APPROVED' | 'EXPIRED' | 'REJECTED' = isRejected
        ? 'REJECTED'
        : isExpired
          ? 'EXPIRED'
          : isApproved
            ? 'APPROVED'
            : 'PENDING';
      const sourceRegister = Array.isArray(p.sourceRegister)
        ? (p.sourceRegister as Array<{ ruleId?: string; url?: string; section?: string }>)
            .filter((s) => s.ruleId && s.url && s.section)
            .map((s) => ({
              ruleId: String(s.ruleId),
              url: String(s.url),
              section: String(s.section),
              defectCategory: classifyRegulatoryUrlDefect(String(s.url)),
            }))
        : [];
      const versionAnnotations = annotationsByPolicyId.get(p.id) ?? [];
      const legacyRepairs = legacyRepairsParsed[p.id] ?? null;
      const shareTerms = shareTermsByVersion.get(p.id);
      const depositLimits = depositLimitsByVersion.get(p.id);
      const history: Array<{
        event: 'PROPOSED' | 'APPROVED' | 'REJECTED';
        actor: string | null;
        at: string;
        branchId: string | null;
        note: string | null;
        historicalNote?: boolean;
      }> = [];
      const proposedLog = logsForVersion.find((l) => l.action === 'nidhi_policy_version_proposed');
      const resolvedMaker = policyUserMap.get(p.makerId) ?? null;
      history.push({
        event: 'PROPOSED',
        actor: resolvedMaker,
        at: p.createdAt.toISOString(),
        branchId: p.makerBranchId,
        note: !resolvedMaker
          ? 'Unknown (legacy record)'
          : proposedLog
            ? null
            : 'Recorded from version creation timestamp (audit log predates WP27)',
        historicalNote: !proposedLog || !resolvedMaker,
      });
      if (p.approval) {
        const approvedLog = logsForVersion.find((l) => l.action === 'nidhi_policy_version_approved');
        const resolvedChecker = policyUserMap.get(p.approval.checkerId) ?? null;
        history.push({
          event: 'APPROVED',
          actor: resolvedChecker,
          at: p.approval.approvedAt.toISOString(),
          branchId: p.approval.checkerBranchId,
          note: !resolvedChecker
            ? 'Unknown (legacy record)'
            : approvedLog
              ? null
              : 'Recorded from approval table (audit log predates WP27)',
          historicalNote: !approvedLog || !resolvedChecker,
        });
      }
      if (rejectionLog && rejection) {
        history.push({
          event: 'REJECTED',
          actor: rejection.checker,
          at: rejectionLog.createdAt.toISOString(),
          branchId: null,
          note: rejection.reason,
        });
      }
      const availableDocuments: Array<{ kind: 'SOURCE' | 'TEMPLATE' | 'ENCRYPTED_EVIDENCE'; label: string; ref: string; hash?: string }> = [
        ...sourceRegister.slice(0, 3).map((s) => ({
          kind: 'SOURCE' as const,
          label: `${s.ruleId}: ${s.section}`,
          ref: s.url,
        })),
        ...parsedDocTemplates.filter((d) => d.status === 'APPROVED').map((d) => ({
          kind: 'TEMPLATE' as const,
          label: `${d.title} (v${d.version})`,
          ref: d.templateCode,
        })),
        ...encryptedDocs
          .filter((e) => e.subjectRef === p.versionCode || e.subjectRef === p.id)
          .map((e) => ({
            kind: 'ENCRYPTED_EVIDENCE' as const,
            label: `${e.category} · ${e.revision}`,
            ref: e.subjectRef,
            hash: e.checksumSha256,
          })),
      ];

      return {
        id: p.id,
        versionCode: p.versionCode,
        legalEntityRef: p.legalEntityRef,
        legalRegime: p.legalRegime,
        evidenceHash: p.evidenceHash,
        signedEvidenceHash: p.approval?.signedEvidenceHash ?? null,
        appliesFrom: p.appliesFrom.toISOString().slice(0, 10),
        appliesUntil: p.appliesUntil.toISOString().slice(0, 10),
        createdAt: p.createdAt.toISOString().slice(0, 10),
        status,
        approved: isApproved,
        expired: isExpired,
        rejected: isRejected,
        approvedAt: p.approval?.approvedAt ? p.approval.approvedAt.toISOString().slice(0, 10) : null,
        makerId: p.makerId,
        maker: policyUserMap.get(p.makerId) ?? null,
        makerBranchId: p.makerBranchId,
        checkerId: p.approval?.checkerId ?? null,
        checker: p.approval?.checkerId ? (policyUserMap.get(p.approval.checkerId) ?? null) : null,
        checkerBranchId: p.approval?.checkerBranchId ?? null,
        rejection,
        canApprove: reviewerRole === 'checker' && status === 'PENDING' && p.makerId !== actor.userId,
        canReject: reviewerRole === 'checker' && status === 'PENDING' && p.makerId !== actor.userId,
        sourceRegister,
        configuredParameters: {
          lendingTerms: p.lendingTerms.map((lt) => ({
            id: lt.id,
            collateralClass: lt.collateralClass,
            maxLtvPct: lt.maxLtvPct.toFixed(2),
            maxTenureMonths: lt.maxTenureMonths,
            maxRateSpreadPct: lt.maxRateSpreadPct.toFixed(2),
            memberExposureCap: lt.memberExposureCap.toFixed(2),
            maxValuationAgeDays: lt.maxValuationAgeDays,
            maxRescheduleShiftDays: lt.maxRescheduleShiftDays,
            requireFirstNamedJointHolder: lt.requireFirstNamedJointHolder,
            approved: Boolean(lt.approvedAt),
          })),
          depositLimits: depositLimits ? {
            minimumFdMonths: depositLimits.minimumFdMonths,
            minimumRdMonths: depositLimits.minimumRdMonths,
            maximumMonths: depositLimits.maximumMonths,
            maximumRate: depositLimits.maximumRate.toFixed(2),
            maximumDepositLiability: depositLimits.maximumDepositLiability.toFixed(2),
            approved: Boolean(depositLimits.approvedAt),
          } : null,
          shareTerms: shareTerms ? {
            nominalValue: shareTerms.nominalValue.toFixed(2),
            minimumFdShares: shareTerms.minimumFdShares,
            minimumRdShares: shareTerms.minimumRdShares,
            minimumAge: shareTerms.minimumAge,
            approved: Boolean(shareTerms.approvedAt),
          } : null,
        },
        availableDocuments,
        approvalHistory: history,
        provenanceAnnotations: versionAnnotations.map((a) => ({
          id: a.id,
          defectCategory: a.defectCategory,
          originalField: a.originalField,
          originalReference: a.originalReference,
          correctedReference: a.correctedReference,
          correctedLabel: a.correctedLabel,
          approvalRef: a.approvalRef,
          annotatedAt: a.createdAt.toISOString(),
        })),
        legacyRepairAnnotation: legacyRepairs,
      };
    }),
    policyDecisions,
    policyEvidence,
    statutoryInputs: statutoryInputs.map((s) => {
      const makerName = policyUserMap.get(s.makerId) ?? null;
      const checkerName = s.checkerId ? (policyUserMap.get(s.checkerId) ?? null) : null;
      return {
        id: s.id,
        asOfDate: s.asOfDate.toISOString().slice(0, 10),
        sourceDocumentRef: s.sourceDocumentRef,
        evidenceHash: canReviewStatutoryInputs && !s.approvedAt ? s.evidenceHash : null,
        effectiveFrom: s.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: s.effectiveTo.toISOString().slice(0, 10),
        paidUpEquityShareCapital: s.paidUpEquityShareCapital.toFixed(2),
        netOwnedFunds: s.netOwnedFunds.toFixed(2),
        eligibleUnencumberedReserve: s.eligibleUnencumberedReserve.toFixed(2),
        approvedReserveReferenceDate: s.approvedReserveReferenceDate.toISOString().slice(0, 10),
        npaGrossAmount: s.npaGrossAmount.toFixed(2),
        npaProvisionHeld: s.npaProvisionHeld.toFixed(2),
        caReviewerId: s.caReviewerId,
        csReviewerId: s.csReviewerId,
        makerName,
        makerUnknown: !makerName,
        checkerName,
        checkerUnknown: Boolean(s.checkerId && !checkerName),
        approved: Boolean(s.approvedAt),
      };
    }),
    snapshot,
    wp29: {
      sourceCompleteness,
      sourceInventory: REGULATORY_SOURCE_INVENTORY,
      sourceArtifacts: sourceArtifacts.map((a) => ({
        ...a,
        notificationDate: a.notificationDate?.toISOString().slice(0, 10) ?? null,
        publicationDate: a.publicationDate?.toISOString().slice(0, 10) ?? null,
        commencementDate: a.commencementDate?.toISOString().slice(0, 10) ?? null,
        retrievedAt: a.retrievedAt?.toISOString() ?? null,
        reviewedAt: a.reviewedAt?.toISOString() ?? null,
      })),
      activeBundle: regulatoryBundles.find((b) => ['SIMULATION_REVIEWED', 'PROFESSIONALLY_REVIEWED'].includes(b.reviewStatus)) ?? null,
      bundles: regulatoryBundles.map((b) => ({
        ...b,
        effectiveFrom: b.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: b.effectiveTo?.toISOString().slice(0, 10) ?? null,
        publishedAt: b.publishedAt?.toISOString() ?? null,
        reviewedAt: b.reviewedAt?.toISOString() ?? null,
      })),
      clauseRevisions: clauseRevisions.map((c) => ({
        ...c,
        effectiveFrom: c.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: c.effectiveTo?.toISOString().slice(0, 10) ?? null,
        reviewedAt: c.reviewedAt?.toISOString() ?? null,
      })),
      starterCatalogue: STARTER_STATUTORY_CLAUSES,
      applicabilityProfiles: applicabilityProfiles.map((ap) => ({
        ...ap,
        incorporationDate: ap.incorporationDate.toISOString().slice(0, 10),
        gazetteDate: ap.gazetteDate?.toISOString().slice(0, 10) ?? null,
        ndh4FiledAt: ap.ndh4FiledAt?.toISOString().slice(0, 10) ?? null,
        auditedStatementDate: ap.auditedStatementDate?.toISOString().slice(0, 10) ?? null,
        effectiveFrom: ap.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: ap.effectiveTo?.toISOString().slice(0, 10) ?? null,
        auditedDepositTotal: ap.auditedDepositTotal?.toFixed(2) ?? null,
        auditedPaidUpCapital: ap.auditedPaidUpCapital?.toFixed(2) ?? null,
        auditedFreeReserves: ap.auditedFreeReserves?.toFixed(2) ?? null,
        accumulatedLosses: ap.accumulatedLosses?.toFixed(2) ?? null,
        intangibleAssets: ap.intangibleAssets?.toFixed(2) ?? null,
        priorYearDividendPct: ap.priorYearDividendPct?.toFixed(2) ?? null,
        externalDepositRateCapPct: ap.externalDepositRateCapPct?.toFixed(2) ?? null,
        highestOfferedDepositRatePct: ap.highestOfferedDepositRatePct?.toFixed(2) ?? null,
        savingsBenchmarkRatePct: ap.savingsBenchmarkRatePct?.toFixed(2) ?? null,
        approvedAt: ap.approvedAt?.toISOString() ?? null,
      })),
      provenanceAnnotations: provenanceAnnotations.map((a) => ({
        ...a,
        annotatedAt: a.createdAt.toISOString(),
      })),
      evaluationSnapshots: evaluationSnapshots.map((s) => ({
        ...s,
        evaluatedAt: s.evaluatedAt.toISOString(),
      })),
    },
    reportCatalogue: NIDHI_REPORT_CATALOGUE.map((report) => ({
      ...report,
      currentOnly: isCurrentNidhiRegister(report.code),
      canDownload: report.scope === 'company_authorized' ? reportAuthority.company : reportAuthority.branch,
    })),
  };
}
