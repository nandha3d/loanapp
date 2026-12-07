import 'server-only';

import prisma from '@/lib/db';
import { calculateDepositPreview, depositCalendarDay, depositQuoteHash } from '@/lib/nidhi/deposits/calculation';
import { depositTerms } from '@/lib/nidhi/deposits/terms';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

export type DepositScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

export async function getNidhiCustomerDepositsData(actor: DepositScopeActor) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const now = new Date();

  const [products, accounts, approvedMembers, corrections, settlements] = await Promise.all([
    prisma.nidhiDepositProductVersion.findMany({
      where: {
        ...scope,
        approvedAt: { not: null },
        effectiveTo: { gt: now },
      },
      orderBy: [{ effectiveFrom: 'desc' }, { versionCode: 'asc' }],
      take: 50,
      select: {
        id: true,
        versionCode: true,
        effectiveFrom: true,
        effectiveTo: true,
        terms: true,
        product: { select: { code: true, kind: true } },
      },
    }),
    prisma.nidhiDepositAccount.findMany({
      where: scope,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        accountNumber: true,
        kind: true,
        status: true,
        openedOn: true,
        maturityDate: true,
        tenureMonths: true,
        contractedAmount: true,
        annualRate: true,
        memberProfile: { select: { memberNumber: true, customer: { select: { name: true } } } },
        productVersion: { select: { versionCode: true, product: { select: { code: true } } } },
        reservations: {
          where: { ...scope, releasedAt: null },
          select: { id: true, reservationType: true, status: true },
          take: 1,
        },
      },
    }),
    prisma.nidhiMemberProfile.findMany({
      where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
      orderBy: { memberNumber: 'asc' },
      take: 100,
      select: { id: true, memberNumber: true, customer: { select: { name: true } } },
    }),
    prisma.nidhiDepositAccrualCorrection.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        correctionType: true,
        businessDate: true,
        netDelta: true,
        status: true,
        account: { select: { accountNumber: true } },
      },
    }),
    prisma.nidhiDepositSettlement.findMany({
      where: scope,
      orderBy: [{ businessDate: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true,
        settlementType: true,
        status: true,
        businessDate: true,
        fundedPrincipal: true,
        grossEarnedInterest: true,
        netPayable: true,
        reviewReason: true,
        account: { select: { accountNumber: true } },
      },
    }),
  ]);

  const activeFds = accounts.filter((a) => a.kind === 'FD' && a.status === 'active').length;
  const activeRds = accounts.filter((a) => a.kind === 'RD' && a.status === 'active').length;

  return {
    summary: {
      activeFds,
      activeRds,
      approvedProducts: products.length,
      pendingSettlements: settlements.filter((s) => s.status === 'REVIEW_REQUIRED' || s.status === 'PENDING').length,
    },
    products: products.map((p) => {
      const parsed = depositTerms.safeParse(p.terms);
      return {
        versionId: p.id,
        productCode: p.product.code,
        kind: p.product.kind,
        versionCode: p.versionCode,
        effectiveFrom: p.effectiveFrom.toISOString().slice(0, 10),
        effectiveTo: p.effectiveTo.toISOString().slice(0, 10),
        calculation: parsed.success ? parsed.data.calculation : '-',
        payoutFrequency: parsed.success ? parsed.data.payoutFrequency : '-',
      };
    }),
    approvedMembers: approvedMembers.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      name: m.customer.name,
    })),
    accounts: accounts.map((a) => ({
      id: a.id,
      accountNumber: a.accountNumber,
      kind: a.kind,
      status: a.status,
      memberNumber: a.memberProfile.memberNumber,
      memberName: a.memberProfile.customer.name,
      productCode: a.productVersion.product.code,
      versionCode: a.productVersion.versionCode,
      openedOn: a.openedOn.toISOString().slice(0, 10),
      maturityDate: a.maturityDate.toISOString().slice(0, 10),
      tenureMonths: a.tenureMonths,
      contractedAmount: a.contractedAmount.toFixed(2),
      annualRate: a.annualRate.toFixed(2),
      encumbered: a.reservations.length > 0,
    })),
    corrections: corrections.map((c) => ({
      id: c.id,
      accountNumber: c.account.accountNumber,
      correctionType: c.correctionType,
      businessDate: c.businessDate.toISOString().slice(0, 10),
      netDelta: c.netDelta.toFixed(2),
      status: c.status,
    })),
    settlements: settlements.map((s) => ({
      id: s.id,
      accountNumber: s.account.accountNumber,
      settlementType: s.settlementType,
      status: s.status,
      businessDate: s.businessDate.toISOString().slice(0, 10),
      fundedPrincipal: s.fundedPrincipal.toFixed(2),
      grossEarnedInterest: s.grossEarnedInterest.toFixed(2),
      netPayable: s.netPayable.toFixed(2),
      reviewReason: s.reviewReason,
    })),
  };
}

export async function quoteNidhiCustomerDeposit(
  actor: DepositScopeActor,
  input: { productCode: string; openedOn: string; tenureMonths: number; amount: string },
) {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const opened = depositCalendarDay(input.openedOn);
  const version = await prisma.nidhiDepositProductVersion.findFirst({
    where: {
      ...scope,
      product: { ...scope, code: input.productCode },
      checkerId: { not: null },
      approvedAt: { lte: new Date() },
      effectiveFrom: { lte: opened },
      effectiveTo: { gt: opened },
    },
    include: { product: true },
  });
  if (!version) throw new Error('NIDHI_DEPOSIT_APPROVED_PRODUCT_REQUIRED');
  const terms = depositTerms.parse(version.terms);
  const quote = calculateDepositPreview(terms, {
    openedOn: input.openedOn,
    tenureMonths: input.tenureMonths,
    amount: input.amount,
  });
  return {
    productCode: version.product.code,
    kind: version.product.kind,
    versionId: version.id,
    quoteHash: depositQuoteHash(version.id, quote),
    quoteOnlyDisclaimer: true as const,
    quote,
  };
}
