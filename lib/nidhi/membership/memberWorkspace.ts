import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { getNidhiCustomerMemberDetail } from '../customerMembers';
import { depositCalendarDay } from '../deposits/calculation';
import { isDepositProductVersionRetiredInTx } from '../deposits/products';
import type { NidhiPolicyActor } from '../policyStore';
import { ensureOnboardingNomineeWorkflow } from './nomineeWorkspace';
import {
  buildMemberLifecycle,
  evaluateMemberServiceEligibility,
  loadOnboardingPolicy,
  requireCurrentOnboardingKyc,
  type DepositProductLifecycleStatus,
  type MemberLifecycleSnapshot,
  type MemberServiceBlocker,
} from './onboardingPolicy';

export type { MemberLifecycleSnapshot, MemberServiceBlocker };

export async function getMemberWorkspace(actor: NidhiPolicyActor, memberId: string) {
  const { tenantId, appType, branchId } = actor;
  const scope = { tenantId, appType, branchId };
  await ensureOnboardingNomineeWorkflow(actor, memberId).catch(() => null);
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
    verifiedNomineeCount, unverifiedNominees, depositVersions, lendingTerms,
    activeFdCandidates, pledgedGoldCount, mortgagedPropertyCount, shareApplications,
  ] = await Promise.all([
    loadOnboardingPolicy(prisma, scope),
    prisma.nidhiOnboardingCase.findMany({
      where: { ...scope, customerId: member.customerId, stage: { not: 'DRAFT' } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 25,
      select: {
        id: true,
        caseRef: true,
        kind: true,
        stage: true,
        admissionShareAppId: true,
        updatedAt: true,
        revisions: {
          where: { submittedAt: { not: null } },
          orderBy: { number: 'desc' },
          take: 1,
          select: { data: true },
        },
      },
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
      where: {
        ...scope,
        memberProfileId: memberId,
        verifiedAt: { not: null },
        status: { notIn: ['SUPERSEDED', 'RETURNED', 'REJECTED'] },
        scopeType: 'MEMBER',
        effectiveFrom: { lte: asOfUtc },
      },
    }),
    prisma.nidhiMemberNominee.findMany({
      where: {
        ...scope,
        memberProfileId: memberId,
        verifiedAt: null,
        status: { in: ['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'RETURNED'] },
      },
      orderBy: [{ revisionNumber: 'desc' }, { nomineeNumber: 'asc' }],
      select: { revision: true, nominationRef: true, status: true, onboardingCaseId: true },
    }),
    prisma.nidhiDepositProductVersion.findMany({
      where: scope,
      select: {
        id: true,
        status: true,
        checkerId: true,
        approvedAt: true,
        effectiveFrom: true,
        effectiveTo: true,
        limits: { select: { policyVersionId: true, approvedAt: true } },
        product: { select: { kind: true } },
      },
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
    prisma.nidhiShareApplication.findMany({
      where: { ...scope, memberProfileId: memberId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        shareClass: true,
        shareCount: true,
        nominalValue: true,
        totalAmount: true,
        createdAt: true,
        allotment: { select: { id: true, shareCount: true } },
      },
    }),
  ]);
  const pendingShareApps = shareApplications.filter((a) => !a.allotment);
  const pendingShareApplications = pendingShareApps.length;

  let hasApprovedFdProduct = false;
  let hasApprovedRdProduct = false;
  const resolveProductStatus = async (kind: 'FD' | 'RD'): Promise<DepositProductLifecycleStatus> => {
    const candidates = depositVersions.filter((v) => v.product.kind === kind && (!policy || v.limits.policyVersionId === policy.id));
    if (candidates.length === 0) return 'MISSING';
    for (const v of candidates) {
      const retired = await isDepositProductVersionRetiredInTx(prisma, tenantId, v.id);
      if (
        !retired &&
        v.checkerId &&
        v.approvedAt &&
        v.approvedAt <= now &&
        v.limits.approvedAt &&
        v.limits.approvedAt <= now &&
        v.effectiveFrom <= asOfUtc &&
        v.effectiveTo > asOfUtc
      ) {
        return 'ACTIVE';
      }
    }
    if (candidates.some((v) => v.status === 'SUBMITTED' || v.status === 'PENDING_REVIEW')) return 'PENDING_REVIEW';
    if (candidates.some((v) => v.checkerId && v.approvedAt && v.effectiveFrom > asOfUtc)) return 'APPROVED_FUTURE';
    if (candidates.some((v) => v.status === 'DRAFT' || v.status === 'RETURNED')) return 'DRAFT';
    if (candidates.some((v) => v.checkerId && v.approvedAt && v.effectiveTo <= asOfUtc)) return 'EXPIRED';
    if (candidates.some((v) => v.status === 'RETIRED')) return 'RETIRED';
    return 'MISSING';
  };
  const fdProductStatus = await resolveProductStatus('FD');
  const rdProductStatus = await resolveProductStatus('RD');
  hasApprovedFdProduct = fdProductStatus === 'ACTIVE';
  hasApprovedRdProduct = rdProductStatus === 'ACTIVE';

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
  const admissionCase = cases.find((c) => c.kind === 'ADMISSION') ?? cases[0] ?? null;
  const deferralReason = ((admissionCase?.revisions?.[0]?.data as { membership?: { nominationDeclinedReason?: string } } | null)?.membership?.nominationDeclinedReason) ?? null;
  const pendingNominee = unverifiedNominees[0] ?? null;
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
    unverifiedNomineeCount: unverifiedNominees.length,
    pendingNomineeRevision: pendingNominee?.revision ?? null,
    nominationDeferralReason: deferralReason,
    hasApprovedFdProduct,
    hasApprovedRdProduct,
    fdProductStatus,
    rdProductStatus,
    approvedLendingClasses: lendingTerms.map((t) => t.collateralClass),
    hasEligibleFdCollateral,
    hasPledgedGoldCollateral: pledgedGoldCount > 0,
    hasMortgagedPropertyCollateral: mortgagedPropertyCount > 0,
    pendingShareApplications,
  });

  const admissionShareApp = admissionCase?.admissionShareAppId
    ? await prisma.nidhiShareApplication.findFirst({
        where: { ...scope, id: admissionCase.admissionShareAppId },
        select: { id: true, subscriptionEventId: true, subscriptionEvent: { select: { reversal: { select: { id: true } } } }, allotment: { select: { id: true } } },
      })
    : null;
  const additionalShareApps = shareApplications.filter((a) => a.id !== admissionCase?.admissionShareAppId);
  const additionalAllottedShares = additionalShareApps.reduce((acc, a) => acc + (a.allotment?.shareCount ?? 0), 0);

  const lifecycle = buildMemberLifecycle({
    stage: admissionCase?.stage ?? (active ? 'ADMITTED' : detail.membershipStatus),
    minimumAdmissionShares: policy?.minimumAdmissionShares ?? 0,
    hasAdmissionShareApp: Boolean(admissionShareApp),
    shareFunded: Boolean(admissionShareApp?.subscriptionEventId && !admissionShareApp.subscriptionEvent?.reversal),
    shareAllotted: Boolean(admissionShareApp?.allotment),
    membershipApproved: active,
    netShareCount: detail.netShareCount,
    hasActiveServices: detail.netShareCount > 0 || detail.deposits.length > 0 || detail.loans.length > 0,
    additionalShareAppsCount: additionalShareApps.length,
    additionalAllottedShares,
  });

  return {
    ...detail, asOf, cases: cases.map((c) => ({ id: c.id, caseRef: c.caseRef, kind: c.kind, stage: c.stage, admissionShareAppId: c.admissionShareAppId, updatedAt: c.updatedAt })), exits, liens, currentKyc, legacyReview: detail.kycStatus === 'verified' && !currentKyc,
    customerId: member.customerId, address: member.customer.address,
    maskedEmail: member.customer.email ? '••••' + member.customer.email.slice(-4) : null,
    totals: { depositPrincipal: sum(detail.deposits.filter((account) => account.status === 'active').map((account) => account.postedPrincipal)),
      loanOutstanding: sum(detail.loans.map((loan) => loan.outstandingPrincipal)) },
    collections: collections.map((receipt) => ({ ref: receipt.receiptRef, date: formatBusinessDate(receipt.collectionDate),
      amount: receipt.totalAmount.toFixed(2), status: receipt.status })),
    nominationSummary: {
      verifiedCount: verifiedNomineeCount,
      pendingCount: unverifiedNominees.length,
      pendingRevision: pendingNominee?.revision ?? null,
      pendingStatus: pendingNominee?.status ?? null,
      nominationRef: pendingNominee?.nominationRef ?? null,
      onboardingCaseId: pendingNominee?.onboardingCaseId ?? admissionCase?.id ?? null,
      deferralReason,
    },
    pendingShareApplications: pendingShareApps.map((a) => ({
      id: a.id,
      shareClass: a.shareClass,
      shareCount: a.shareCount,
      nominalValue: a.nominalValue.toFixed(2),
      totalAmount: a.totalAmount.toFixed(2),
      createdAt: formatBusinessDate(a.createdAt),
    })),
    pendingShareTotal: pendingShareApps.reduce((acc, a) => acc + a.shareCount, 0),
    pendingShareValue: pendingShareApps
      .reduce((acc, a) => acc.plus(a.totalAmount), new Prisma.Decimal(0))
      .toFixed(2),
    eligibility,
    lifecycle,
  };
}
