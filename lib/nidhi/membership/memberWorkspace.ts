import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { getNidhiCustomerMemberDetail } from '../customerMembers';
import type { NidhiPolicyActor } from '../policyStore';
import { loadOnboardingPolicy, requireCurrentOnboardingKyc } from './onboardingPolicy';

export async function getMemberWorkspace(actor: NidhiPolicyActor, memberId: string) {
  const { tenantId, appType, branchId } = actor;
  const scope = { tenantId, appType, branchId };
  const detail = await getNidhiCustomerMemberDetail(actor, memberId);
  const member = await prisma.nidhiMemberProfile.findFirstOrThrow({
    where: { ...scope, id: memberId, customer: { ...scope, deletedAt: null } },
    select: { customerId: true, customer: { select: { email: true, address: true } } },
  });
  const [policy, cases, collections, exits, liens] = await Promise.all([
    loadOnboardingPolicy(prisma, scope),
    prisma.nidhiOnboardingCase.findMany({
      where: { ...scope, customerId: member.customerId, stage: { not: 'DRAFT' } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 25,
      select: { id: true, caseRef: true, stage: true, updatedAt: true },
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
  ]);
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
  const asOf = formatBusinessDate(new Date());
  return {
    ...detail, asOf, cases, exits, liens, currentKyc, legacyReview: detail.kycStatus === 'verified' && !currentKyc,
    customerId: member.customerId, address: member.customer.address,
    maskedEmail: member.customer.email ? '••••' + member.customer.email.slice(-4) : null,
    totals: { depositPrincipal: sum(detail.deposits.filter((account) => account.status === 'active').map((account) => account.postedPrincipal)),
      loanOutstanding: sum(detail.loans.map((loan) => loan.outstandingPrincipal)) },
    collections: collections.map((receipt) => ({ ref: receipt.receiptRef, date: formatBusinessDate(receipt.collectionDate),
      amount: receipt.totalAmount.toFixed(2), status: receipt.status })),
    eligibility: {
      shares: active && currentKyc && !!policy, fd: active && currentKyc && !!policy && detail.netShareCount >= policy.minimumFdShares,
      rd: active && currentKyc && !!policy && detail.netShareCount >= policy.minimumRdShares, lending: active && currentKyc && !!policy,
      minimumFd: policy?.minimumFdShares, minimumRd: policy?.minimumRdShares,
    },
  };
}
