import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { getNidhiCustomerMemberDetail } from '../customerMembers';
import { depositCalendarDay } from '../deposits/calculation';
import { isDepositProductVersionRetiredInTx } from '../deposits/products';
import type { NidhiPolicyActor } from '../policyStore';
import { buildMemberLifecycle, evaluateMemberServiceEligibility, loadOnboardingPolicy, requireCurrentOnboardingKyc, type MemberLifecycleSnapshot, type MemberServiceBlocker } from './onboardingPolicy';

export type { MemberLifecycleSnapshot, MemberServiceBlocker };

export async function getMemberWorkspace(actor: NidhiPolicyActor, memberId: string) {
  const { tenantId, appType, branchId } = actor;
  const scope = { tenantId, appType, branchId };
  const detail = await getNidhiCustomerMemberDetail(actor, memberId);
  const member = await prisma.nidhiMemberProfile.findFirstOrThrow({
    where: { ...scope, id: memberId, customer: { ...scope, deletedAt: null } },
    select: { customerId: true, customer: { select: { email: true, address: true } } },
  });
  const now = new Date();
  const asOf = formatBusinessDate(now);
  const asOfUtc = depositCalendarDay(asOf);

  const [
    policy, cases, collections, exits, liens,
    verifiedNomineeCount, depositVersions, lendingTerms,
    activeFdCandidates, pledgedGoldCount, mortgagedPropertyCount, pendingShareApplications,
  ] = await Promise.all([
    loadOnboardingPolicy(prisma, scope),
    prisma.nidhiOnboardingCase.findMany({
      where: { ...scope, customerId: member.customerId, stage: { not: 'DRAFT' } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 25,
      select: { id: true, caseRef: true, kind: true, stage: true, admissionShareAppId: true, updatedAt: true },
    }),
    prisma.nidhiCollectionReceipt.findMany({
      where: { ...scope, memberProfileId: memberId, customerId: member.customerId },
      orderBy: [{ collectionDate: 'desc' }, { id: 'desc' }], take: 25,
      select: { receiptRef: true, collectionDate: true, totalAmount: true, status: true },
    }),
    prisma.nidhiMemberExit.findMany({
      where: { ...scope, memberProfileId: memberId }, orderBy: { createdAt: 'desc' }, take: 25,
      select: { id: true, requestKey: true, status: true, createdAt: true },
    }),
    prisma.nidhiDepositAccount.count({
      where: { ...scope, memberProfileId: memberId, reservations: { some: { ...scope, releasedAt: null } } },
    }),
    prisma.nidhiMemberNominee.count({
      where: { ...scope, memberProfileId: memberId, verifiedAt: { not: null }, effectiveFrom: { lte: asOfUtc } },
    }),
    prisma.nidhiDepositProductVersion.findMany({
      where: {
        ...scope,
        checkerId: { not: null },
        approvedAt: { lte: now },
        effectiveFrom: { lte: asOfUtc },
        effectiveTo: { gt: asOfUtc },
        limits: { approvedAt: { lte: now } },
      },
      select: { id: true, limits: { select: { policyVersionId: true } }, product: { select: { kind: true } } },
    }),
    prisma.nidhiLendingPolicyTerms.findMany({
      where: {
        tenantId, appType, approvedAt: { not: null },
        policyVersion: { appliesFrom: { lte: now }, appliesUntil: { gt: now }, approval: { is: { approvedAt: { lte: now } } } },
      },
      select: { collateralClass: true },
    }),
    prisma.nidhiDepositAccount.findMany({
      where: {
        ...scope, memberProfileId: memberId, kind: 'FD', status: 'active',
        openedOn: { lte: asOfUtc }, maturityDate: { gt: asOfUtc },
        reservations: { none: { ...scope, releasedAt: null } },
      },
      select: {
        id: true, contractedAmount: true,
        jointHolders: { orderBy: { holderOrder: 'asc' }, select: { memberProfileId: true, holderOrder: true } },
      },
    }),
    prisma.goldLoanCollateral.count({
      where: { tenantId, branchId, customerId: member.customerId, releaseStatus: 'pledged' },
    }),
    prisma.propertyCollateral.count({
      where: { tenantId, branchId, customerId: member.customerId, mortgageStatus: 'mortgaged' },
    }),
    prisma.nidhiShareApplication.count({
      where: { ...scope, memberProfileId: memberId, allotment: null },
    }),
  ]);

  let hasApprovedFdProduct = false;
  let hasApprovedRdProduct = false;
  if (policy) {
    for (const v of depositVersions) {
      if (v.limits.policyVersionId !== policy.id) continue;
      if (await isDepositProductVersionRetiredInTx(prisma, tenantId, v.id)) continue;
      if (v.product.kind === 'FD') hasApprovedFdProduct = true;
      if (v.product.kind === 'RD') hasApprovedRdProduct = true;
    }
  }

  let hasEligibleFdCollateral = false;
  for (const fd of activeFdCandidates) {
    const isFirst = fd.jointHolders.length === 0 || (fd.jointHolders[0].holderOrder === 1 && fd.jointHolders[0].memberProfileId === memberId);
    if (!isFirst) continue;
    const funded = await prisma.nidhiDepositContribution.aggregate({
      where: { ...scope, accountId: fd.id, valueDate: { lte: asOfUtc }, event: { ...scope, businessDate: { lte: asOfUtc }, reversal: { is: null } } },
      _sum: { amount: true },
    });
    if (funded._sum.amount?.eq(fd.contractedAmount)) {
      hasEligibleFdCollateral = true;
      break;
    }
  }

  let currentKyc = detail.kycStatus === 'verified';
  if (currentKyc) {
    try {
      await requireCurrentOnboardingKyc(prisma, scope, member.customerId);
    } catch (error) {
      if (!(error instanceof Error && /^NIDHI_(MEMBER_KYC|EVIDENCE|KYC_)/.test(error.message))) throw error;
      currentKyc = false;
    }
  }
  const active = detail.membershipStatus === 'approved';
  const sum = (values: string[]) => values.length ? values.reduce((total, item) => total.add(item), new Prisma.Decimal(0)).toFixed(2) : null;
  const eligibility = evaluateMemberServiceEligibility({
    membershipApproved: active,
    currentKyc,
    hasOnboardingPolicy: !!policy,
    netShareCount: detail.netShareCount,
    nominalValue: policy?.nominalValue ?? null,
    minimumFdShares: policy?.minimumFdShares ?? null,
    minimumRdShares: policy?.minimumRdShares ?? null,
    minimumSavingsShares: policy?.minimumSavingsShares ?? null,
    verifiedNomineeCount,
    hasApprovedFdProduct,
    hasApprovedRdProduct,
    approvedLendingClasses: lendingTerms.map((t) => t.collateralClass),
    hasEligibleFdCollateral,
    hasPledgedGoldCollateral: pledgedGoldCount > 0,
    hasMortgagedPropertyCollateral: mortgagedPropertyCount > 0,
    pendingShareApplications,
  });

  const admissionCase = cases.find((c) => c.kind === 'ADMISSION') ?? cases[0] ?? null;
  const admissionShareApp = admissionCase?.admissionShareAppId
    ? await prisma.nidhiShareApplication.findFirst({
        where: { ...scope, id: admissionCase.admissionShareAppId },
        select: { id: true, subscriptionEventId: true, subscriptionEvent: { select: { reversal: { select: { id: true } } } }, allotment: { select: { id: true } } },
      })
    : null;

  const lifecycle = buildMemberLifecycle({
    stage: admissionCase?.stage ?? (active ? 'ADMITTED' : detail.membershipStatus),
    minimumAdmissionShares: policy?.minimumAdmissionShares ?? 0,
    hasAdmissionShareApp: Boolean(admissionShareApp),
    shareFunded: Boolean(admissionShareApp?.subscriptionEventId && !admissionShareApp.subscriptionEvent?.reversal),
    shareAllotted: Boolean(admissionShareApp?.allotment),
    membershipApproved: active,
    netShareCount: detail.netShareCount,
    hasActiveServices: detail.netShareCount > 0 || detail.deposits.length > 0 || detail.loans.length > 0,
  });

  return {
    ...detail, asOf, cases, exits, liens, currentKyc, legacyReview: detail.kycStatus === 'verified' && !currentKyc,
    customerId: member.customerId, address: member.customer.address,
    maskedEmail: member.customer.email ? '••••' + member.customer.email.slice(-4) : null,
    totals: { depositPrincipal: sum(detail.deposits.filter((account) => account.status === 'active').map((account) => account.postedPrincipal)),
      loanOutstanding: sum(detail.loans.map((loan) => loan.outstandingPrincipal)) },
    collections: collections.map((receipt) => ({ ref: receipt.receiptRef, date: formatBusinessDate(receipt.collectionDate),
      amount: receipt.totalAmount.toFixed(2), status: receipt.status })),
    eligibility,
    lifecycle,
  };
}
