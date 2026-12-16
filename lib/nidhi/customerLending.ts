import 'server-only';

import prisma from '@/lib/db';
import { resolveNidhiAuthorityRoleInTx } from '@/lib/nidhi/authority';
import { listCollateralCustodyRecords } from '@/lib/nidhi/collateralCustody';
import { listAvailableBankStatementLines, listCustomerPolicyDecisions } from '@/lib/nidhi/customerPolicyDecision';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { listAllLoanSchemeRevisions, listApprovedLoanSchemes } from '@/lib/nidhi/loanSchemes';

export type LendingScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

export async function getNidhiCustomerLendingData(actor: LendingScopeActor) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const now = new Date();

  const [
    securedLoans,
    terms,
    pendingTerms,
    activePolicyVersion,
    approvedMembers,
    unencumberedFds,
    policyDecisions,
    bankLines,
    staffCandidates,
    collateralCustody,
    pendingLifecycleApprovals,
    loanDrafts,
    loanSchemes,
    canonicalLoanSchemes,
    collateralValuations,
    collateralCustodyEvents,
    pendingLoanSchemes,
] = await Promise.all([
    prisma.nidhiSecuredLoan.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.nidhiLendingPolicyTerms.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        approvedAt: { not: null },
      },
      orderBy: [{ collateralClass: 'asc' }, { approvedAt: 'desc' }],
      take: 25,
    }),
    prisma.nidhiLendingPolicyTerms.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        approvedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.nidhiPolicyVersion.findFirst({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        approval: { is: { approvedAt: { lte: now } } },
        appliesFrom: { lte: now },
        appliesUntil: { gt: now },
      },
      orderBy: { appliesFrom: 'desc' },
      select: { id: true },
    }),
    prisma.nidhiMemberProfile.findMany({
      where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
      orderBy: { memberNumber: 'asc' },
      take: 100,
      select: {
        id: true,
        memberNumber: true,
        customerId: true,
        customer: { select: { name: true, customerCode: true } },
      },
    }),
    prisma.nidhiDepositAccount.findMany({
      where: {
        ...scope,
        kind: 'FD',
        status: 'active',
        reservations: { none: { ...scope, releasedAt: null } },
      },
      orderBy: { accountNumber: 'asc' },
      take: 100,
      select: {
        id: true,
        accountNumber: true,
        contractedAmount: true,
        maturityDate: true,
        memberProfile: { select: { customerId: true, memberNumber: true } },
      },
    }),
    listCustomerPolicyDecisions(actor, ['sanctionSecuredLoan', 'fundSecuredLoan', 'recoverLoan']),
    listAvailableBankStatementLines(actor),
    prisma.user.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        role: { in: ['admin', 'superadmin'] },
        status: 'active',
        deletedAt: null,
      },
      select: { id: true, username: true },
      take: 50,
    }),
    listCollateralCustodyRecords(actor.tenantId),
    prisma.accountingApproval.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: actor.branchId,
        status: 'pending',
        entityType: {
          in: [
            'nidhi_collateral_release',
            'nidhi_collateral_disposal',
            'nidhi_collateral_coverage_breach',
            'nidhi_loan_write_off',
            'nidhi_loan_reschedule',
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.appSetting.findMany({
      where: {
        tenantId: actor.tenantId,
        group: 'nidhi_loan_drafts',
        key: { startsWith: `nidhi_loan_draft:${actor.branchId}:` },
      },
      orderBy: { key: 'desc' },
      take: 50,
    }),
    listApprovedLoanSchemes(actor.tenantId),
    listAllLoanSchemeRevisions(actor.tenantId, actor.branchId),
    prisma.nidhiCollateralValuation.findMany({
      where: { ...scope, status: 'ACTIVE' },
      orderBy: { valuationDate: 'desc' },
      take: 100,
    }),
    prisma.nidhiCollateralCustodyEvent.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.accountingApproval.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        entityType: 'nidhi_loan_scheme',
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, entityId: true, requestedById: true, reviewNote: true, createdAt: true },
    }),
  ]);

  const checkerUsers: { id: string; username: string }[] = [];
  for (const candidate of staffCandidates) {
    const resolved = await resolveNidhiAuthorityRoleInTx(prisma, {
      tenantId: actor.tenantId,
      branchId: actor.branchId,
      userId: candidate.id,
    });
    if (resolved === 'checker') checkerUsers.push(candidate);
  }

  const loanIds = securedLoans.map((s) => s.loanId);
  const memberIds = securedLoans.map((s) => s.memberProfileId);

  const [loans, members] = await Promise.all([
    loanIds.length > 0
      ? prisma.loan.findMany({
          where: { ...scope, id: { in: loanIds }, deletedAt: null },
          select: {
            id: true,
            loanCode: true,
            principal: true,
            outstandingPrincipal: true,
            interestRate: true,
            tenure: true,
            status: true,
            npaStatus: true,
            startDate: true,
          },
        })
      : Promise.resolve([]),
    memberIds.length > 0
      ? prisma.nidhiMemberProfile.findMany({
          where: { ...scope, id: { in: memberIds } },
          select: {
            id: true,
            memberNumber: true,
            customer: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const loanMap = new Map(loans.map((l) => [l.id, l]));
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const rows = securedLoans.map((sl) => {
    const loan = loanMap.get(sl.loanId);
    const member = memberMap.get(sl.memberProfileId);
    return {
      id: sl.id,
      loanId: sl.loanId,
      loanCode: loan?.loanCode ?? sl.loanId,
      memberNumber: member?.memberNumber ?? '-',
      memberName: member?.customer.name ?? '-',
      collateralClass: sl.collateralClass,
      principal: loan ? loan.principal.toFixed(2) : '0.00',
      outstandingPrincipal: loan?.outstandingPrincipal ? loan.outstandingPrincipal.toFixed(2) : (loan ? loan.principal.toFixed(2) : '0.00'),
      interestRate: loan?.interestRate ? loan.interestRate.toFixed(2) : '0.00',
      tenure: loan?.tenure ?? 0,
      status: loan?.status ?? 'sanctioned',
      npaBucket: loan?.npaStatus ?? 'standard',
      collateralReleaseStatus: sl.collateralReleaseStatus,
      funded: Boolean(sl.fundingEventId),
    };
  });

  return {
    summary: {
      totalLoans: rows.length,
      pendingFunding: rows.filter((r) => r.status === 'sanctioned' && !r.funded).length,
      activeLoans: rows.filter((r) => r.status === 'active' || r.status === 'overdue').length,
      approvedTerms: terms.length,
    },
    loans: rows,
    terms: terms.map((t) => ({
      id: t.id,
      collateralClass: t.collateralClass,
      maxLtvPct: t.maxLtvPct.toFixed(2),
      maxTenureMonths: t.maxTenureMonths,
      maxRateSpreadPct: t.maxRateSpreadPct.toFixed(2),
      memberExposureCap: t.memberExposureCap.toFixed(2),
      maxValuationAgeDays: t.maxValuationAgeDays,
    })),
    pendingTerms: pendingTerms.map((t) => ({
      id: t.id,
      collateralClass: t.collateralClass,
      maxLtvPct: t.maxLtvPct.toFixed(2),
      maxTenureMonths: t.maxTenureMonths,
      maxRateSpreadPct: t.maxRateSpreadPct.toFixed(2),
      memberExposureCap: t.memberExposureCap.toFixed(2),
      maxValuationAgeDays: t.maxValuationAgeDays,
      evidenceHash: t.evidenceHash,
    })),
    activePolicyVersionId: activePolicyVersion?.id ?? null,
    policyDecisions,
    bankLines,
    checkerUsers,
    approvedMembers: approvedMembers.map((m) => ({
      id: m.id,
      customerId: m.customerId,
      memberNumber: m.memberNumber,
      name: m.customer.name,
    })),
    unencumberedFds: unencumberedFds.map((fd) => ({
      id: fd.id,
      accountNumber: fd.accountNumber,
      customerId: fd.memberProfile.customerId,
      memberNumber: fd.memberProfile.memberNumber,
      amount: fd.contractedAmount.toFixed(2),
      maturityDate: fd.maturityDate.toISOString().slice(0, 10),
    })),
    collateralCustody,
    loanDrafts: loanDrafts.flatMap((row) => {
      try {
        const parsed = JSON.parse(row.value) as {
          draftId: string;
          loanCode: string;
          customerId: string;
          memberNumber: string;
          memberName: string;
          collateralClass: 'GOLD' | 'PROPERTY' | 'FD_LIEN';
          collateralId?: string;
          collateralLabel?: string;
          requestedPrincipal: string;
          tenureMonths: number;
          annualRatePct: number;
          purpose?: string;
          status: 'DRAFT_ENTRY' | 'COLLATERAL_LINKED' | 'SANCTIONED';
          createdAt: string;
          updatedAt: string;
        };
        return [parsed];
      } catch {
        return [];
      }
    }),
    loanSchemes,
    canonicalLoanSchemes,
    collateralValuations: collateralValuations.map((v) => ({
      id: v.id,
      collateralRef: v.collateralRef,
      collateralClass: v.collateralClass,
      valuationDate: v.valuationDate.toISOString().slice(0, 10),
      validUntilDate: v.validUntilDate.toISOString().slice(0, 10),
      grossMarketValue: v.grossMarketValue.toFixed(2),
      eligibleValue: v.eligibleValue.toFixed(2),
      status: v.status,
    })),
    collateralCustodyEvents: collateralCustodyEvents.map((e) => ({
      id: e.id,
      collateralRef: e.collateralRef,
      loanId: e.loanId,
      eventType: e.eventType,
      vaultLocation: e.vaultLocation,
      handoverReceiptRef: e.handoverReceiptRef,
      createdAt: e.createdAt.toISOString(),
    })),
    pendingLoanSchemes: pendingLoanSchemes.map((p) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(p.reviewNote ?? '{}') as Record<string, unknown>;
      } catch {}
      return {
        approvalId: p.id,
        schemeId: p.entityId,
        requestedById: p.requestedById,
        createdAt: p.createdAt.toISOString(),
        code: String(parsed.code ?? ''),
        versionCode: String(parsed.versionCode ?? ''),
        collateralClass: String(parsed.collateralClass ?? ''),
        effectiveFrom: String(parsed.effectiveFrom ?? ''),
        effectiveTo: String(parsed.effectiveTo ?? ''),
      };
    }),
    pendingLifecycleApprovals: pendingLifecycleApprovals.map((a) => ({
      id: a.id,
      entityType: a.entityType,
      entityId: a.entityId,
      requestedById: a.requestedById,
      reviewNote: a.reviewNote ?? '',
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
