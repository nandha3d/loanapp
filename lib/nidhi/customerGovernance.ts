import 'server-only';

import prisma from '@/lib/db';
import { getNidhiOperationalQueueCounts } from '@/lib/nidhi/approvals';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { buildAuthoritativeEntityComplianceSnapshot, NIDHI_REPORT_CATALOGUE } from '@/lib/nidhi/reports';

export type GovernanceScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

export async function getNidhiCustomerApprovalsData(actor: GovernanceScopeActor) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const [queues, requests] = await Promise.all([
    getNidhiOperationalQueueCounts(scope),
    prisma.approvalRequest.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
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
        createdAt: true,
        reviewedAt: true,
        requestedBy: { select: { username: true } },
        reviewedBy: { select: { username: true } },
      },
    }),
  ]);

  return {
    queues,
    requests: requests.map((r) => ({
      id: r.id,
      requestType: r.requestType,
      entityType: r.entityType,
      entityId: r.entityId,
      status: r.status,
      reason: r.reason,
      requestedBy: r.requestedBy.username,
      reviewedBy: r.reviewedBy?.username ?? null,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    })),
  };
}

export async function getNidhiCustomerComplianceData(
  actor: GovernanceScopeActor,
  businessDate: string,
  reviewerRole: 'maker' | 'checker' | null,
) {
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const [policyVersions, statutoryInputs] = await Promise.all([
    prisma.nidhiPolicyVersion.findMany({
      where: tenantScope,
      orderBy: { appliesFrom: 'desc' },
      take: 25,
      include: { approval: { select: { approvedAt: true, checkerId: true } } },
    }),
    prisma.nidhiStatutoryInput.findMany({
      where: tenantScope,
      orderBy: { asOfDate: 'desc' },
      take: 25,
    }),
  ]);

  let snapshot: Awaited<ReturnType<typeof buildAuthoritativeEntityComplianceSnapshot>> | null = null;
  if (actor.role === 'superadmin' && reviewerRole === 'checker') {
    try {
      snapshot = await buildAuthoritativeEntityComplianceSnapshot(actor, businessDate);
    } catch {
      snapshot = null;
    }
  }

  return {
    policyVersions: policyVersions.map((p) => ({
      id: p.id,
      versionCode: p.versionCode,
      appliesFrom: p.appliesFrom.toISOString().slice(0, 10),
      appliesUntil: p.appliesUntil.toISOString().slice(0, 10),
      approved: Boolean(p.approval),
      approvedAt: p.approval?.approvedAt ? p.approval.approvedAt.toISOString().slice(0, 10) : null,
    })),
    statutoryInputs: statutoryInputs.map((s) => ({
      id: s.id,
      asOfDate: s.asOfDate.toISOString().slice(0, 10),
      sourceDocumentRef: s.sourceDocumentRef,
      netOwnedFunds: s.netOwnedFunds.toFixed(2),
      npaGrossAmount: s.npaGrossAmount.toFixed(2),
      npaProvisionHeld: s.npaProvisionHeld.toFixed(2),
      approved: Boolean(s.approvedAt),
    })),
    snapshot,
    reportCatalogue: NIDHI_REPORT_CATALOGUE,
  };
}
