import 'server-only';

import prisma from '@/lib/db';
import { listAvailableBankStatementLines, listCustomerPolicyDecisions } from '@/lib/nidhi/customerPolicyDecision';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

export type CustomerScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

function maskTail(value: string | null | undefined, visible = 4): string {
  const raw = (value ?? '').trim();
  if (!raw) return '-';
  if (raw.length <= visible) return '*'.repeat(raw.length);
  return `${'*'.repeat(Math.max(4, raw.length - visible))}${raw.slice(-visible)}`;
}

export async function getNidhiCustomerMembersData(actor: CustomerScopeActor, searchRaw = '') {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const query = searchRaw.trim();

  const [members, shareTerms, candidateCustomers] = await Promise.all([
    prisma.nidhiMemberProfile.findMany({
      where: {
        ...scope,
        customer: { ...scope, deletedAt: null },
        ...(query
          ? {
              OR: [
                { memberNumber: { contains: query } },
                { customer: { customerCode: { contains: query } } },
                { customer: { name: { contains: query } } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        memberNumber: true,
        membershipStatus: true,
        dateOfBirth: true,
        joinedAt: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            name: true,
            phone: true,
            kycStatus: true,
            status: true,
          },
        },
        _count: {
          select: {
            nominees: true,
            deposits: true,
          },
        },
      },
    }),
    prisma.nidhiShareTerms.findFirst({
      where: { ...scope, approvedAt: { not: null } },
      orderBy: { approvedAt: 'desc' },
      select: {
        id: true,
        nominalValue: true,
        minimumFdShares: true,
        minimumRdShares: true,
        minimumAge: true,
      },
    }),
    prisma.customer.findMany({
      where: {
        ...scope,
        status: 'active',
        deletedAt: null,
        nidhiMembership: { is: null },
      },
      orderBy: { name: 'asc' },
      take: 50,
      select: {
        id: true,
        customerCode: true,
        name: true,
        kycStatus: true,
      },
    }),
  ]);

  const memberIds = members.map((m) => m.id);
  const customerIds = members.map((m) => m.customer.id);

  const [shareTotals, loanCounts, policyDecisions, nominees] = await Promise.all([
    memberIds.length > 0
      ? prisma.nidhiShareTransaction.groupBy({
          by: ['memberProfileId'],
          where: {
            ...scope,
            memberProfileId: { in: memberIds },
            event: { ...scope, reversal: { is: null } },
          },
          _sum: { shareCount: true },
        })
      : Promise.resolve([]),
    customerIds.length > 0
      ? prisma.loan.groupBy({
          by: ['customerId'],
          where: {
            ...scope,
            customerId: { in: customerIds },
            status: { in: ['active', 'overdue', 'sanctioned', 'npa'] },
            deletedAt: null,
          },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    listCustomerPolicyDecisions(actor, ['admitMember', 'verifyNominees', 'exitMembership']),
    memberIds.length > 0
      ? prisma.nidhiMemberNominee.findMany({
          where: { ...scope, memberProfileId: { in: memberIds } },
          orderBy: [{ effectiveFrom: 'desc' }, { nomineeNumber: 'asc' }],
          select: {
            id: true,
            memberProfileId: true,
            revision: true,
            nomineeNumber: true,
            nomineeRef: true,
            relationship: true,
            sharePct: true,
            effectiveFrom: true,
            verifiedAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const shareMap = new Map(shareTotals.map((s) => [s.memberProfileId, s._sum.shareCount ?? 0]));
  const loanMap = new Map(loanCounts.map((l) => [l.customerId, l._count._all]));

  return {
    shareTerms: shareTerms
      ? {
          id: shareTerms.id,
          nominalValue: shareTerms.nominalValue.toFixed(2),
          minimumFdShares: shareTerms.minimumFdShares,
          minimumRdShares: shareTerms.minimumRdShares,
          minimumAge: shareTerms.minimumAge,
        }
      : null,
    candidateCustomers,
    policyDecisions,
    nominees: nominees.map((n) => ({
      id: n.id,
      memberProfileId: n.memberProfileId,
      revision: n.revision,
      nomineeNumber: n.nomineeNumber,
      nomineeRef: n.nomineeRef,
      relationship: n.relationship,
      sharePct: n.sharePct.toFixed(2),
      effectiveFrom: n.effectiveFrom.toISOString().slice(0, 10),
      verified: Boolean(n.verifiedAt),
    })),
    members: members.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      membershipStatus: m.membershipStatus,
      dateOfBirth: m.dateOfBirth.toISOString().slice(0, 10),
      joinedAt: m.joinedAt ? m.joinedAt.toISOString().slice(0, 10) : null,
      customerId: m.customer.id,
      customerCode: m.customer.customerCode,
      name: m.customer.name,
      maskedPhone: maskTail(m.customer.phone, 4),
      kycStatus: m.customer.kycStatus,
      nomineeCount: m._count.nominees,
      depositCount: m._count.deposits,
      loanCount: loanMap.get(m.customer.id) ?? 0,
      shareCount: shareMap.get(m.id) ?? 0,
    })),
  };
}

export async function getNidhiCustomerMemberDetail(actor: CustomerScopeActor, memberId: string) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...scope, id: memberId, customer: { ...scope, deletedAt: null } },
    select: {
      id: true,
      memberNumber: true,
      membershipStatus: true,
      dateOfBirth: true,
      joinedAt: true,
      customer: {
        select: { id: true, customerCode: true, name: true, phone: true, kycStatus: true },
      },
    },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');

  const [nominees, allotments, deposits, loans] = await Promise.all([
    prisma.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id },
      orderBy: [{ effectiveFrom: 'desc' }, { nomineeNumber: 'asc' }],
    }),
    prisma.nidhiShareAllotment.findMany({
      where: { ...scope, memberProfileId: member.id },
      orderBy: { allotmentDate: 'desc' },
    }),
    prisma.nidhiDepositAccount.findMany({
      where: { ...scope, memberProfileId: member.id },
      orderBy: { openedOn: 'desc' },
      select: { id: true, accountNumber: true, kind: true, status: true, contractedAmount: true },
    }),
    prisma.loan.findMany({
      where: { ...scope, customerId: member.customer.id, deletedAt: null },
      orderBy: { startDate: 'desc' },
      select: { id: true, loanCode: true, status: true, principal: true, outstandingPrincipal: true },
    }),
  ]);

  return {
    id: member.id,
    memberNumber: member.memberNumber,
    membershipStatus: member.membershipStatus,
    dateOfBirth: member.dateOfBirth.toISOString().slice(0, 10),
    joinedAt: member.joinedAt ? member.joinedAt.toISOString().slice(0, 10) : null,
    customerCode: member.customer.customerCode,
    name: member.customer.name,
    maskedPhone: maskTail(member.customer.phone, 4),
    kycStatus: member.customer.kycStatus,
    nominees: nominees.map((n) => ({
      id: n.id,
      revision: n.revision,
      nomineeNumber: n.nomineeNumber,
      nomineeRef: n.nomineeRef,
      relationship: n.relationship,
      sharePct: n.sharePct.toFixed(2),
      effectiveFrom: n.effectiveFrom.toISOString().slice(0, 10),
      verified: Boolean(n.verifiedAt),
    })),
    allotments: allotments.map((a) => ({
      id: a.id,
      certificateNo: a.certificateNo,
      shareCount: a.shareCount,
      paidAmount: a.paidAmount.toFixed(2),
      allotmentDate: a.allotmentDate.toISOString().slice(0, 10),
    })),
    deposits: deposits.map((d) => ({
      id: d.id,
      accountNumber: d.accountNumber,
      kind: d.kind,
      status: d.status,
      contractedAmount: d.contractedAmount.toFixed(2),
    })),
    loans: loans.map((l) => ({
      id: l.id,
      loanCode: l.loanCode,
      status: l.status,
      principal: l.principal.toFixed(2),
      outstandingPrincipal: (l.outstandingPrincipal ?? l.principal).toFixed(2),
    })),
  };
}

export async function getNidhiCustomerSharesData(actor: CustomerScopeActor) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };

  const now = new Date();
  const [
    approvedMembers,
    shareTerms,
    pendingShareTerms,
    activePolicyVersion,
    applications,
    certificates,
    transfers,
    dividends,
    exits,
    policyDecisions,
    bankLines,
  ] = await Promise.all([
    prisma.nidhiMemberProfile.findMany({
      where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
      orderBy: { memberNumber: 'asc' },
      take: 100,
      select: {
        id: true,
        memberNumber: true,
        customer: { select: { name: true, customerCode: true } },
      },
    }),
    prisma.nidhiShareTerms.findFirst({
      where: { ...scope, approvedAt: { not: null } },
      orderBy: { approvedAt: 'desc' },
      select: { id: true, nominalValue: true, minimumFdShares: true, minimumRdShares: true, minimumAge: true },
    }),
    prisma.nidhiShareTerms.findMany({
      where: { ...scope, approvedAt: null },
      orderBy: { id: 'desc' },
      take: 10,
      select: {
        id: true,
        policyVersionId: true,
        nominalValue: true,
        minimumFdShares: true,
        minimumRdShares: true,
        minimumAge: true,
      },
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
      select: { id: true, versionCode: true },
    }),
    prisma.nidhiShareApplication.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        shareClass: true,
        shareCount: true,
        nominalValue: true,
        totalAmount: true,
        subscriptionEventId: true,
        createdAt: true,
        memberProfile: { select: { id: true, memberNumber: true, customer: { select: { name: true } } } },
        allotment: { select: { id: true, certificateNo: true, distinctiveFrom: true, distinctiveTo: true, allotmentDate: true } },
      },
    }),
    prisma.nidhiShareCertificate.findMany({
      where: scope,
      orderBy: { issuedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        allotmentId: true,
        serialNumber: true,
        distinctiveFrom: true,
        distinctiveTo: true,
        shareCount: true,
        status: true,
        issuedAt: true,
      },
    }),
    prisma.nidhiShareTransfer.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        requestKey: true,
        shares: true,
        status: true,
        reason: true,
        createdAt: true,
      },
    }),
    prisma.nidhiDividendDeclaration.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        fyCode: true,
        resolutionRef: true,
        eligibleShares: true,
        dividendRatePct: true,
        totalGross: true,
        status: true,
        recordDate: true,
      },
    }),
    prisma.nidhiMemberExit.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        requestKey: true,
        exitType: true,
        status: true,
        blockerReason: true,
        createdAt: true,
      },
    }),
    listCustomerPolicyDecisions(actor, ['approveShareTerms', 'allotShares', 'transferShares', 'payDividend']),
    listAvailableBankStatementLines(actor),
  ]);

  return {
    shareTerms: shareTerms
      ? {
          id: shareTerms.id,
          nominalValue: shareTerms.nominalValue.toFixed(2),
          minimumFdShares: shareTerms.minimumFdShares,
          minimumRdShares: shareTerms.minimumRdShares,
          minimumAge: shareTerms.minimumAge,
        }
      : null,
    pendingShareTerms: pendingShareTerms.map((t) => ({
      id: t.id,
      policyVersionId: t.policyVersionId,
      nominalValue: t.nominalValue.toFixed(2),
      minimumFdShares: t.minimumFdShares,
      minimumRdShares: t.minimumRdShares,
      minimumAge: t.minimumAge,
    })),
    activePolicyVersionId: activePolicyVersion?.id ?? null,
    policyDecisions,
    bankLines,
    approvedMembers: approvedMembers.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      name: m.customer.name,
      customerCode: m.customer.customerCode,
    })),
    applications: applications.map((a) => ({
      id: a.id,
      memberProfileId: a.memberProfile.id,
      memberNumber: a.memberProfile.memberNumber,
      memberName: a.memberProfile.customer.name,
      shareClass: a.shareClass,
      shareCount: a.shareCount,
      nominalValue: a.nominalValue.toFixed(2),
      totalAmount: a.totalAmount.toFixed(2),
      funded: Boolean(a.subscriptionEventId),
      allotment: a.allotment
        ? {
            id: a.allotment.id,
            certificateNo: a.allotment.certificateNo,
            range: `${a.allotment.distinctiveFrom}-${a.allotment.distinctiveTo}`,
            date: a.allotment.allotmentDate.toISOString().slice(0, 10),
          }
        : null,
      createdAt: a.createdAt.toISOString().slice(0, 10),
    })),
    certificates: certificates.map((c) => ({
      id: c.id,
      allotmentId: c.allotmentId,
      serialNumber: c.serialNumber,
      range: `${c.distinctiveFrom}-${c.distinctiveTo}`,
      shareCount: c.shareCount,
      status: c.status,
      issuedAt: c.issuedAt.toISOString().slice(0, 10),
    })),
    transfers: transfers.map((t) => ({
      id: t.id,
      requestKey: t.requestKey,
      shares: t.shares,
      status: t.status,
      reason: t.reason,
      createdAt: t.createdAt.toISOString().slice(0, 10),
    })),
    dividends: dividends.map((d) => ({
      id: d.id,
      fyCode: d.fyCode,
      resolutionRef: d.resolutionRef,
      eligibleShares: d.eligibleShares,
      dividendRatePct: d.dividendRatePct.toFixed(2),
      totalGross: d.totalGross.toFixed(2),
      status: d.status,
      recordDate: d.recordDate.toISOString().slice(0, 10),
    })),
    exits: exits.map((e) => ({
      id: e.id,
      requestKey: e.requestKey,
      exitType: e.exitType,
      status: e.status,
      blockerReason: e.blockerReason,
      createdAt: e.createdAt.toISOString().slice(0, 10),
    })),
  };
}
