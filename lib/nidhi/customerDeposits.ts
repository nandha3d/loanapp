import { fixedDepositFundingReference } from './deposits/accounts';
import 'server-only';

import prisma from '@/lib/db';
import { listAvailableBankStatementLines, listCustomerPolicyDecisions } from '@/lib/nidhi/customerPolicyDecision';
import { calculateDepositPreview, depositCalendarDay, depositQuoteHash } from '@/lib/nidhi/deposits/calculation';
import { listStoredFdCertificates } from '@/lib/nidhi/deposits/fdLifecycle';
import { depositTerms } from '@/lib/nidhi/deposits/terms';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { listApprovedLoanSchemes } from '@/lib/nidhi/loanSchemes';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';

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
  const reviewer = await resolveNidhiAuthorityRole(actor);

  const [products, accounts, approvedMembers, corrections, settlements, contributions, activePolicyVersion, policyDecisions, bankLines, limits, productVersions, fdCertificates, loanSchemes, pendingGov] = await Promise.all([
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
        accountId: true,
        settlementType: true,
        status: true,
        businessDate: true,
        quoteHash: true,
        fundedPrincipal: true,
        grossEarnedInterest: true,
        netPayable: true,
        reviewReason: true,
        account: { select: { accountNumber: true } },
      },
    }),
    prisma.nidhiDepositContribution.findMany({
      where: { ...scope, event: { ...scope, reversal: { is: null } } },
      orderBy: [{ valueDate: 'desc' }, { createdAt: 'desc' }],
      take: 50,
      select: {
        id: true,
        accountId: true,
        requestKey: true,
        amount: true,
        valueDate: true,
        eventId: true,
        account: { select: { accountNumber: true, kind: true } },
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
      select: { id: true },
    }),
    listCustomerPolicyDecisions(actor, [
      'openDeposit', 'acceptDeposit', 'correctFinancialEvent', 'closeDeposit', 'renewDeposit',
      'approveDepositLimits', 'publishDepositProduct', 'payInterest',
    ]),
    listAvailableBankStatementLines(actor),
    !reviewer ? [] : prisma.nidhiDepositLimits.findMany({ where: scope, orderBy: { id: 'desc' }, take: 50 }),
    !reviewer ? [] : prisma.nidhiDepositProductVersion.findMany({
      where: scope, orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }], take: 50,
      include: { product: { select: { code: true, kind: true } } },
    }),
    listStoredFdCertificates(actor.tenantId),
    listApprovedLoanSchemes(actor.tenantId),
    prisma.accountingApproval.findMany({
      where: {
        tenantId: actor.tenantId,
        entityType: { in: ['nidhi_deposit_product_retire', 'nidhi_loan_scheme', 'nidhi_loan_scheme_retire', 'nidhi_rd_reschedule'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, entityType: true, entityId: true, status: true, reviewNote: true },
    }),
  ]);
  const retiredDepositVersionIds = new Set(
    pendingGov.filter((g) => g.entityType === 'nidhi_deposit_product_retire' && g.status === 'approved').map((g) => g.entityId),
  );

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
    limits: limits.map((limit) => ({
      id: limit.id, policyVersionId: limit.policyVersionId,
      minimumFdMonths: limit.minimumFdMonths, minimumRdMonths: limit.minimumRdMonths,
      maximumMonths: limit.maximumMonths, maximumRate: limit.maximumRate.toFixed(6),
      maximumDepositLiability: limit.maximumDepositLiability.toFixed(2),
      evidenceHash: limit.evidenceHash, approved: Boolean(limit.approvedAt),
    })),
    productVersions: productVersions.map((version) => ({
      id: version.id, code: version.product.code, kind: version.product.kind, versionCode: version.versionCode,
      effectiveFrom: version.effectiveFrom.toISOString().slice(0, 10), effectiveTo: version.effectiveTo.toISOString().slice(0, 10),
      evidenceHash: version.evidenceHash, approved: Boolean(version.approvedAt),
      rateBands: depositTerms.parse(version.terms).rateBands,
    })),
    approvedMembers: approvedMembers.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      name: m.customer.name,
    })),
    accounts: accounts.map((a) => ({
      id: a.id,
      fundingReference: a.kind === 'FD' ? fixedDepositFundingReference(a.id) : null,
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
    activePolicyVersionId: activePolicyVersion?.id ?? null,
    policyDecisions,
    bankLines,
    contributions: contributions.map((c) => ({
      id: c.id,
      accountId: c.accountId,
      accountNumber: c.account.accountNumber,
      kind: c.account.kind,
      requestKey: c.requestKey,
      amount: c.amount.toFixed(2),
      valueDate: c.valueDate.toISOString().slice(0, 10),
      eventId: c.eventId,
    })),
    settlements: settlements.map((s) => ({
      id: s.id,
      accountId: s.accountId,
      accountNumber: s.account.accountNumber,
      settlementType: s.settlementType,
      status: s.status,
      businessDate: s.businessDate.toISOString().slice(0, 10),
      quoteHash: s.quoteHash,
      fundedPrincipal: s.fundedPrincipal.toFixed(2),
      grossEarnedInterest: s.grossEarnedInterest.toFixed(2),
      netPayable: s.netPayable.toFixed(2),
      reviewReason: s.reviewReason,
    })),
    retiredDepositVersionIds: [...retiredDepositVersionIds],
    fdCertificates,
    loanSchemes,
    pendingGovernance: pendingGov.filter((g) => g.status === 'pending'),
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
  const retired = await prisma.accountingApproval.findFirst({
    where: {
      tenantId: actor.tenantId,
      entityType: 'nidhi_deposit_product_retire',
      entityId: version.id,
      status: 'approved',
    },
    select: { id: true },
  });
  if (retired) throw new Error('NIDHI_PRODUCT_RETIRED');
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
    versionCode: version.versionCode,
    expiresAt: `${input.openedOn}T23:59:59.999Z`,
    quoteHash: depositQuoteHash(version.id, quote),
    quoteOnlyDisclaimer: true as const,
    quote,
  };
}
