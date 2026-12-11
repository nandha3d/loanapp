import 'server-only';

import { z } from 'zod';
import prisma from '@/lib/db';
import { computeCanonicalPayloadHash, findScopedNidhiReviewSubject, getNidhiOperationalQueueCounts, nidhiReviewRequestScope } from '@/lib/nidhi/approvals';
import { envReviewerRole, resolveNidhiStaffAuthoritiesInTx } from '@/lib/nidhi/authority';
import { listCustomerPolicyDecisions, listCustomerPolicyEvidence } from '@/lib/nidhi/customerPolicyDecision';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { listRecoveryAndExportData } from '@/lib/nidhi/recoveryLifecycle';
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
  'FD_RD_DEPOSIT_LEDGER', 'GOLD_CUSTODY_AND_VALUATION', 'NPA_AND_PROVISIONING',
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

export async function getNidhiCustomerApprovalsData(actor: GovernanceScopeActor, reviewer: 'maker' | 'checker' | null) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const [queues, requests] = await Promise.all([
    getNidhiOperationalQueueCounts(scope),
    !reviewer ? [] : prisma.approvalRequest.findMany({
      where: {
        ...nidhiReviewRequestScope(scope),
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
  const [policyVersions, statutoryInputs, policyDecisions, policyEvidence] = await Promise.all([
    prisma.nidhiPolicyVersion.findMany({
      where: tenantScope,
      orderBy: { appliesFrom: 'desc' },
      take: 25,
      include: { approval: { select: { approvedAt: true, checkerId: true } } },
    }),
    !reportAuthority.company && reviewerRole !== 'maker' ? [] : prisma.nidhiStatutoryInput.findMany({
      where: { ...tenantScope, ...(!reportAuthority.company ? { makerId: actor.userId } : {}) },
      orderBy: { asOfDate: 'desc' },
      take: 25,
    }),
    listCustomerPolicyDecisions(actor),
    listCustomerPolicyEvidence(actor, reviewerRole),
  ]);

  let snapshot: Awaited<ReturnType<typeof buildAuthoritativeEntityComplianceSnapshot>> | null = null;
  if (canReviewStatutoryInputs) {
    try {
      snapshot = await buildAuthoritativeEntityComplianceSnapshot(actor, businessDate);
    } catch {
      snapshot = null;
    }
  }

  const recoveryAndExports = await listRecoveryAndExportData(actor.tenantId);
  const govRows = await prisma.appSetting.findMany({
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
  });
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
    policyVersions: policyVersions.map((p) => ({
      id: p.id,
      versionCode: p.versionCode,
      evidenceHash: reviewerRole === 'checker' && !p.approval ? p.evidenceHash : null,
      appliesFrom: p.appliesFrom.toISOString().slice(0, 10),
      appliesUntil: p.appliesUntil.toISOString().slice(0, 10),
      approved: Boolean(p.approval),
      approvedAt: p.approval?.approvedAt ? p.approval.approvedAt.toISOString().slice(0, 10) : null,
    })),
    policyDecisions,
    policyEvidence,
    statutoryInputs: statutoryInputs.map((s) => ({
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
      approved: Boolean(s.approvedAt),
    })),
    snapshot,
    reportCatalogue: NIDHI_REPORT_CATALOGUE.map((report) => ({
      ...report,
      currentOnly: isCurrentNidhiRegister(report.code),
      canDownload: report.scope === 'company_authorized' ? reportAuthority.company : reportAuthority.branch,
    })),
  };
}
