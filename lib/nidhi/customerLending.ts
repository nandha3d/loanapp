import 'server-only';

import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

export type LendingScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

export async function getNidhiCustomerLendingData(actor: LendingScopeActor) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };

  const [securedLoans, terms, approvedMembers, unencumberedFds] = await Promise.all([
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
  ]);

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
  };
}
