import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { contractedDepositQuote, scopedDepositAccount } from './deposits/accounts';
import { depositCalendarDay } from './deposits/calculation';
import { depositTerms } from './deposits/terms';
import {
  activateNidhiDepositLienInTx,
  assertNidhiDepositUnencumberedInTx,
  lockNidhiMemberAndDeposits,
  releaseNidhiDepositReservationInTx,
  reserveNidhiDepositInTx,
} from './deposits/accountLocks';
import { requireNidhiMember } from './membership/members';
import { nidhiApprovalIntentRef } from './approvalIntent';
import { NIDHI_APP_TYPE } from './edition';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from './policyStore';
import {
  lockSandboxLedger,
  nidhiPostingIntentRef,
  postNidhiSandboxEventInTx,
  requireNidhiSandboxDecision,
} from '@/lib/accounting/nidhiLedger';
import { planNidhiPosting, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';

export const NIDHI_ALLOWED_COLLATERAL_CLASSES = ['GOLD', 'PROPERTY', 'FD_LIEN'] as const;
export type NidhiCollateralClass = (typeof NIDHI_ALLOWED_COLLATERAL_CLASSES)[number];

export const NIDHI_GATED_COLLATERAL_CLASSES = ['GOVT_SECURITY', 'INSURANCE'] as const;

export const NIDHI_COLLATERAL_LIMITS: Record<
  NidhiCollateralClass,
  { maxLtvPct: number; maxTenureMonths: number }
> = {
  GOLD: { maxLtvPct: 80, maxTenureMonths: 12 },
  PROPERTY: { maxLtvPct: 50, maxTenureMonths: 84 },
  FD_LIEN: { maxLtvPct: 90, maxTenureMonths: 120 },
};

function parsePaise(raw: string | number): bigint {
  const s = typeof raw === 'number' ? raw.toFixed(2) : String(raw).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error(`NIDHI_INVALID_DECIMAL_AMOUNT: ${raw}`);
  }
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(frac.padEnd(2, '0'));
}

function formatPaise(paise: bigint): string {
  const sign = paise < BigInt(0) ? '-' : '';
  const abs = paise < BigInt(0) ? -paise : paise;
  const whole = abs / BigInt(100);
  const frac = String(abs % BigInt(100)).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

/** Half-up integer division for positive BigInts. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  const q = numerator / denominator;
  const r = numerator % denominator;
  return r * BigInt(2) >= denominator ? q + BigInt(1) : q;
}

/**
 * Pure Decimal/BigInt-paise equal-month reducing-balance interest:
 * interest = roundHalfUp(principalPaise * annualRatePct / 1200)
 * Example: ₹100,000.00 @ 14.75% -> ₹1,229.17; ₹90,000.00 @ 14.75% -> ₹1,106.25.
 */
export function computeNidhiMonthlySimpleInterest(
  principalStr: string | number,
  annualRatePct: number,
): string {
  const principalPaise = parsePaise(principalStr);
  if (principalPaise <= BigInt(0)) throw new Error('Principal must be positive');
  if (!Number.isFinite(annualRatePct) || annualRatePct < 0) {
    throw new Error('Annual rate must be non-negative');
  }
  const rateBps = BigInt(Math.round(annualRatePct * 100)); // 14.75% -> 1475 bps
  const interestPaise = divRoundHalfUp(principalPaise * rateBps, BigInt(120000));
  return formatPaise(interestPaise);
}

export type NidhiScheduleInstallment = {
  instalmentNo: number;
  dueDate: string;
  openingPrincipal: string;
  principalComponent: string;
  interestComponent: string;
  totalDue: string;
  closingPrincipal: string;
};

/**
 * Pure reducing-balance schedule using equal-month simple interest accrual
 * and deterministic final-instalment residual absorption.
 */
export function buildNidhiReducingBalanceSchedule(input: {
  principal: string | number;
  annualRatePct: number;
  tenureMonths: number;
  startDate: Date;
}): NidhiScheduleInstallment[] {
  const principalPaise = parsePaise(input.principal);
  if (principalPaise <= BigInt(0)) throw new Error('Principal must be positive');
  const tenure = Math.trunc(input.tenureMonths);
  if (!(tenure > 0)) throw new Error('Tenure months must be positive');

  const basePrincipalPerMonth = principalPaise / BigInt(tenure);
  let remaining = principalPaise;
  const rows: NidhiScheduleInstallment[] = [];

  for (let i = 1; i <= tenure; i++) {
    const due = new Date(input.startDate);
    due.setUTCMonth(due.getUTCMonth() + i);
    const opening = remaining;
    const interestStr = computeNidhiMonthlySimpleInterest(
      formatPaise(opening),
      input.annualRatePct,
    );
    const interestPaise = parsePaise(interestStr);
    const principalComponent =
      i === tenure ? remaining : basePrincipalPerMonth;
    const closing = remaining - principalComponent;
    remaining = closing;

    rows.push({
      instalmentNo: i,
      dueDate: due.toISOString().slice(0, 10),
      openingPrincipal: formatPaise(opening),
      principalComponent: formatPaise(principalComponent),
      interestComponent: interestStr,
      totalDue: formatPaise(principalComponent + interestPaise),
      closingPrincipal: formatPaise(closing),
    });
  }
  return rows;
}

export type NidhiLoanPolicyCheckInput = {
  tenantId: string;
  appType: string;
  branchId: string;
  memberStatus: string;
  isFirstNamedJointHolder: boolean;
  collateralClass: string;
  assessedValue: string | number;
  requestedPrincipal: string | number;
  tenureMonths: number;
  annualRatePct: number;
  highestDepositRatePct: number;
  existingMemberExposure: string | number;
  memberExposureCap: string | number;
  fundingSource?: string;
  valuationAgeDays?: number;
  maxValuationAgeDays?: number;
  fdMaturityDate?: Date | null;
  loanMaturityDate?: Date | null;
  fdAlreadyLiened?: boolean;
  allowUnapprovedRateStep?: boolean;
};

export function validateNidhiSecuredLoanPolicy(
  input: NidhiLoanPolicyCheckInput,
): { maxEligibleAmount: string; ltvPct: string; maxAllowedRatePct: number } {
  if (!input.tenantId || !input.branchId || input.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_SCOPE_MISMATCH');
  }
  if (input.allowUnapprovedRateStep) {
    throw new Error('NIDHI_UNAPPROVED_RATE_STEP_PROHIBITED');
  }
  if (input.fundingSource === 'BANK_BORROWING') {
    throw new Error('NIDHI_RULE_6L_BORROW_TO_ON_LEND_PROHIBITED');
  }
  if (input.memberStatus !== 'approved') {
    throw new Error('NIDHI_MEMBER_NOT_ELIGIBLE');
  }
  if (!input.isFirstNamedJointHolder) {
    throw new Error('NIDHI_FIRST_NAMED_JOINT_HOLDER_REQUIRED');
  }

  const colClass = String(input.collateralClass || '').toUpperCase();
  if ((NIDHI_GATED_COLLATERAL_CLASSES as readonly string[]).includes(colClass)) {
    throw new Error(`NIDHI_COLLATERAL_CLASS_GATED: ${colClass} requires approved valuation rules`);
  }
  if (!(NIDHI_ALLOWED_COLLATERAL_CLASSES as readonly string[]).includes(colClass)) {
    throw new Error(`NIDHI_PROHIBITED_COLLATERAL_OR_UNSECURED: ${colClass || 'NONE'}`);
  }

  const typedClass = colClass as NidhiCollateralClass;
  const limits = NIDHI_COLLATERAL_LIMITS[typedClass];
  if (input.tenureMonths <= 0 || input.tenureMonths > limits.maxTenureMonths) {
    throw new Error(
      `NIDHI_TENURE_EXCEEDS_STATUTORY_MAX: ${typedClass} max ${limits.maxTenureMonths} months`,
    );
  }

  const maxAge = input.maxValuationAgeDays ?? 30;
  if (input.valuationAgeDays != null && input.valuationAgeDays > maxAge) {
    throw new Error('NIDHI_STALE_COLLATERAL_VALUATION');
  }

  const maxAllowedRatePct = Math.round((input.highestDepositRatePct + 7.5) * 100) / 100;
  if (input.annualRatePct > maxAllowedRatePct + 1e-9) {
    throw new Error(
      `NIDHI_RULE_16_RATE_EXCEEDS_CAP: Max allowed is ${maxAllowedRatePct}% (highest deposit + 7.5%)`,
    );
  }

  const assessedPaise = parsePaise(input.assessedValue);
  const requestedPaise = parsePaise(input.requestedPrincipal);
  if (assessedPaise <= BigInt(0) || requestedPaise <= BigInt(0)) {
    throw new Error('Assessed value and requested principal must be positive');
  }

  const maxEligiblePaise = (assessedPaise * BigInt(limits.maxLtvPct)) / BigInt(100);
  if (requestedPaise > maxEligiblePaise) {
    throw new Error(
      `NIDHI_LTV_EXCEEDED: ${typedClass} max ${limits.maxLtvPct}% LTV allows ${formatPaise(maxEligiblePaise)}`,
    );
  }

  const existingExposurePaise = parsePaise(input.existingMemberExposure);
  const memberCapPaise = parsePaise(input.memberExposureCap);
  if (existingExposurePaise + requestedPaise > memberCapPaise) {
    throw new Error('NIDHI_MEMBER_EXPOSURE_CAP_EXCEEDED');
  }

  if (typedClass === 'FD_LIEN') {
    if (input.fdAlreadyLiened) {
      throw new Error('NIDHI_FD_ALREADY_LIENED_CONCURRENT_PLEDGE');
    }
    if (
      !input.fdMaturityDate ||
      !input.loanMaturityDate ||
      input.fdMaturityDate.getTime() < input.loanMaturityDate.getTime()
    ) {
      throw new Error('NIDHI_FD_MATURITY_BEFORE_LOAN_MATURITY');
    }
  }

  const ltvBps = divRoundHalfUp(requestedPaise * BigInt(10000), assessedPaise);
  return {
    maxEligibleAmount: formatPaise(maxEligiblePaise),
    ltvPct: formatPaise(ltvBps),
    maxAllowedRatePct,
  };
}

export function readNidhiSecuredApplicationEvidence(
  actor: NidhiPolicyActor,
  input: {
    member: { customerId: string } | { memberNumber: string };
    deposit?: { id: string } | { accountNumber: string } | null;
  },
) {
  const { tenantId, appType, branchId } = actor;
  const scope = { tenantId, appType, branchId };
  const today = depositCalendarDay(formatBusinessDate(new Date()));
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const memberLookup = 'customerId' in input.member
      ? { customerId: input.member.customerId }
      : { memberNumber: input.member.memberNumber };
    const profile = await tx.nidhiMemberProfile.findFirst({
      where: { ...scope, ...memberLookup }, select: { id: true },
    });
    if (!profile) throw new Error('NIDHI_APPROVED_MEMBER_REQUIRED');
    const member = await requireNidhiMember(tx, actor, profile.id);
    if (input.deposit === undefined) return { memberNumber: member.memberNumber, deposit: null };

    if (!input.deposit) throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    const depositLookup = 'id' in input.deposit ? { id: input.deposit.id } : { accountNumber: input.deposit.accountNumber };
    const target = await tx.nidhiDepositAccount.findFirst({
      where: { ...scope, ...depositLookup, memberProfileId: member.id, kind: 'FD', status: 'active',
        openedOn: { lte: today }, maturityDate: { gt: today } },
      select: { id: true },
    });
    if (!target) throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    const account = await scopedDepositAccount(tx, actor, target.id);
    const version = account.productVersion;
    const { quote } = contractedDepositQuote(account);
    if (!version.approvedAt || version.tenantId !== tenantId || version.appType !== appType || version.branchId !== branchId ||
        quote.maturityDate !== account.maturityDate.toISOString().slice(0, 10)) {
      throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    }
    const funding = await tx.nidhiDepositContribution.aggregate({
      where: { ...scope, accountId: account.id, valueDate: { lte: today },
        event: { ...scope, businessDate: { lte: today }, reversal: { is: null } } },
      _sum: { amount: true },
    });
    if (!funding._sum.amount?.eq(account.contractedAmount)) throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    return {
      memberNumber: member.memberNumber,
      deposit: { accountNumber: account.accountNumber, maturityDate: quote.maturityDate,
        postedPrincipal: funding._sum.amount.toFixed(2) },
    };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function quoteNidhiSecuredLoanFromServer(
  actor: NidhiPolicyActor,
  input: {
    customerId: string;
    collateralClass: NidhiCollateralClass;
    collateralId?: string;
    requestedPrincipal: string;
    tenureMonths: number;
    annualRatePct: number;
    startDate?: Date;
  },
) {
  const deposit = input.collateralClass === 'FD_LIEN'
    ? input.collateralId ? { id: input.collateralId } : null
    : undefined;
  await readNidhiSecuredApplicationEvidence(actor, { member: { customerId: input.customerId }, deposit });
  throw new Error('NIDHI_LENDING_TERMS_AND_COLLATERAL_APPROVAL_REQUIRED');
}

/**
 * Integrates secured loan funding directly with Developer 1's atomic Nidhi sandbox ledger.
 * Builds the `loan_funded` posting plan, verifies policy intent, and posts in `tx`.
 */
export function buildNidhiLoanFundingDraft(
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    loanId: string;
    principal: string;
  },
) {
  const plan = planNidhiPosting('loan_funded', { principal: input.principal });
  const draft = {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    kind: 'loan_funded' as const,
    subjectRef: input.loanId,
    components: { principal: input.principal },
  };
  const intentReference = nidhiPostingIntentRef(actor, matrix, draft);
  return { plan, draft, intentReference };
}

export async function postNidhiLoanFundingInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    decisionId: string;
    settlementLineId: string;
    loanId: string;
    principal: string;
  },
) {
  return postNidhiSandboxEventInTx(tx, actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    settlementLineId: input.settlementLineId,
    kind: 'loan_funded',
    subjectRef: input.loanId,
    components: { principal: input.principal },
  });
}

export async function readAuthoritativeHighestDepositRate(
  tx: Prisma.TransactionClient,
  tenantId: string,
  appType: string,
  asOfDate: Date,
): Promise<number> {
  const versions = await tx.nidhiDepositProductVersion.findMany({
    where: {
      tenantId,
      appType,
      approvedAt: { not: null },
      effectiveFrom: { lte: asOfDate },
      effectiveTo: { gt: asOfDate },
    },
    select: { terms: true },
  });
  let maxRate = 0;
  for (const v of versions) {
    const parsed = depositTerms.safeParse(v.terms);
    if (parsed.success) {
      for (const band of parsed.data.rateBands) {
        const rate = Number(band.annualRate);
        if (Number.isFinite(rate) && rate > maxRate) maxRate = rate;
      }
    }
  }
  return maxRate;
}

export interface NidhiLoanSanctionInput {
  loanCode: string;
  customerId: string;
  collateralClass: NidhiCollateralClass;
  collateralId?: string;
  requestedPrincipal: string;
  tenureMonths: number;
  annualRatePct: number;
  startDate: Date;
  memberExposureCap: string;
  highestDepositRatePct?: number;
  policyVersionId: string;
  decisionId: string;
}

export function buildNidhiLoanSanctionIntent(
  actor: NidhiPolicyActor,
  input: Omit<NidhiLoanSanctionInput, 'decisionId'>,
) {
  return nidhiApprovalIntentRef(actor, 'sanctionSecuredLoan', input.loanCode, [
    input.customerId,
    input.collateralClass,
    input.collateralId ?? null,
    input.requestedPrincipal,
    input.tenureMonths,
    input.annualRatePct,
    input.startDate.toISOString().slice(0, 10),
    input.memberExposureCap,
    input.policyVersionId,
  ]);
}

export async function sanctionNidhiSecuredLoanInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  input: NidhiLoanSanctionInput,
) {
  await lockSandboxLedger(tx, actor, 'check');
  const { tenantId, appType, branchId } = actor;
  const scope = { tenantId, appType, branchId };

  const existing = await tx.loan.findFirst({
    where: { tenantId, appType, loanCode: input.loanCode, deletedAt: null },
    include: { instalments: { orderBy: { instalmentNo: 'asc' } } },
  });
  if (existing) {
    if (
      existing.branchId !== branchId ||
      existing.customerId !== input.customerId ||
      !existing.principal.eq(input.requestedPrincipal)
    ) {
      throw new Error('NIDHI_LOAN_SANCTION_CONFLICT');
    }
    return existing;
  }

  const intentRef = buildNidhiLoanSanctionIntent(actor, input);
  await requireNidhiSandboxDecision(tx, actor, input.decisionId, input.loanCode, 'sanctionSecuredLoan', intentRef);

  const profile = await tx.nidhiMemberProfile.findFirst({
    where: { ...scope, customerId: input.customerId },
    select: { id: true },
  });
  if (!profile) throw new Error('NIDHI_APPROVED_MEMBER_REQUIRED');
  await lockNidhiMemberAndDeposits(
    tx,
    scope,
    profile.id,
    input.collateralClass === 'FD_LIEN' && input.collateralId ? [input.collateralId] : [],
  );
  const member = await requireNidhiMember(tx, actor, profile.id);

  // Company-wide authoritative exposure across branches
  const activeLoans = await tx.loan.findMany({
    where: {
      tenantId,
      appType,
      customerId: input.customerId,
      status: { in: ['sanctioned', 'active', 'overdue'] },
      deletedAt: null,
    },
    select: { id: true, principal: true, outstandingPrincipal: true, collateralDetails: true },
  });
  const existingExposure = activeLoans.reduce(
    (sum, l) => sum.plus(l.outstandingPrincipal ?? l.principal),
    new Prisma.Decimal(0),
  );

  const today = depositCalendarDay(formatBusinessDate(input.startDate));
  const derivedMaxDepositRate =
    input.highestDepositRatePct ?? (await readAuthoritativeHighestDepositRate(tx, tenantId, appType, today));

  let assessedValue = '0.00';
  let valuationAgeDays = 0;
  let fdMaturityDate: Date | null = null;
  let depositAccountId: string | null = null;

  if (input.collateralClass === 'FD_LIEN') {
    if (!input.collateralId) throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    await assertNidhiDepositUnencumberedInTx(tx, scope, input.collateralId);
    const evidence = await readNidhiSecuredApplicationEvidence(actor, {
      member: { customerId: input.customerId },
      deposit: { id: input.collateralId },
    });
    if (!evidence.deposit) throw new Error('NIDHI_FD_EVIDENCE_REQUIRED');
    // Ensure no concurrent active/sanctioned loan already holds a lien on this FD
    const competingLien = activeLoans.some((l) => {
      if (!l.collateralDetails) return false;
      try {
        const parsed = JSON.parse(l.collateralDetails) as { depositAccountId?: string; lienStatus?: string };
        return parsed.depositAccountId === input.collateralId && parsed.lienStatus !== 'RELEASED';
      } catch {
        return false;
      }
    });
    if (competingLien) throw new Error('NIDHI_FD_ALREADY_LIENED_CONCURRENT_PLEDGE');
    assessedValue = evidence.deposit.postedPrincipal;
    fdMaturityDate = new Date(`${evidence.deposit.maturityDate}T00:00:00.000Z`);
    depositAccountId = input.collateralId;
  } else if (input.collateralClass === 'GOLD') {
    if (!input.collateralId) throw new Error('NIDHI_COLLATERAL_RECORD_REQUIRED');
    const gold = await tx.goldLoanCollateral.findFirst({
      where: { id: input.collateralId, tenantId, branchId, customerId: input.customerId },
      select: { assessedValue: true, valuationDate: true, releaseStatus: true },
    });
    if (!gold || !gold.assessedValue || gold.releaseStatus !== 'pledged') {
      throw new Error('NIDHI_GOLD_COLLATERAL_NOT_FOUND');
    }
    assessedValue = gold.assessedValue.toFixed(2);
    valuationAgeDays = gold.valuationDate
      ? Math.floor((input.startDate.getTime() - gold.valuationDate.getTime()) / 86_400_000)
      : 999;
  } else {
    if (!input.collateralId) throw new Error('NIDHI_COLLATERAL_RECORD_REQUIRED');
    const prop = await tx.propertyCollateral.findFirst({
      where: { id: input.collateralId, tenantId, branchId, customerId: input.customerId },
      select: { marketValue: true, valuationDate: true, mortgageStatus: true },
    });
    if (!prop || !prop.marketValue || prop.mortgageStatus !== 'mortgaged') {
      throw new Error('NIDHI_PROPERTY_COLLATERAL_NOT_FOUND');
    }
    assessedValue = prop.marketValue.toFixed(2);
    valuationAgeDays = prop.valuationDate
      ? Math.floor((input.startDate.getTime() - prop.valuationDate.getTime()) / 86_400_000)
      : 999;
  }

  const loanMaturityDate = new Date(
    Date.UTC(input.startDate.getUTCFullYear(), input.startDate.getUTCMonth() + input.tenureMonths, input.startDate.getUTCDate()),
  );

  validateNidhiSecuredLoanPolicy({
    tenantId,
    appType,
    branchId,
    memberStatus: 'ACTIVE',
    isFirstNamedJointHolder: true,
    collateralClass: input.collateralClass,
    assessedValue,
    requestedPrincipal: input.requestedPrincipal,
    tenureMonths: input.tenureMonths,
    annualRatePct: input.annualRatePct,
    highestDepositRatePct: derivedMaxDepositRate,
    existingMemberExposure: existingExposure.toFixed(2),
    memberExposureCap: input.memberExposureCap,
    valuationAgeDays,
    fdMaturityDate,
    loanMaturityDate,
    fdAlreadyLiened: false,
  });

  const schedule = buildNidhiReducingBalanceSchedule({
    principal: input.requestedPrincipal,
    annualRatePct: input.annualRatePct,
    tenureMonths: input.tenureMonths,
    startDate: input.startDate,
  });
  const totalPayablePaise = schedule.reduce((acc, row) => acc + parsePaise(row.totalDue), BigInt(0));
  const quoteHash = createHash('sha256')
    .update(JSON.stringify({ loanCode: input.loanCode, memberNumber: member.memberNumber, schedule }))
    .digest('hex');

  const createdLoan = await tx.loan.create({
    data: {
      tenantId,
      appType,
      branchId,
      customerId: input.customerId,
      loanCode: input.loanCode,
      loanType: input.collateralClass === 'GOLD' ? 'gold' : input.collateralClass === 'PROPERTY' ? 'property' : 'fd_lien',
      isSecured: true,
      principal: input.requestedPrincipal,
      outstandingPrincipal: input.requestedPrincipal,
      deduction: '0.00',
      disbursed: input.requestedPrincipal,
      frequency: 'monthly',
      tenure: input.tenureMonths,
      startDate: input.startDate,
      endDate: loanMaturityDate,
      perInstalment: schedule[0]?.totalDue ?? input.requestedPrincipal,
      penaltyRate: '0.00',
      totalInstalments: schedule.length,
      totalPayable: formatPaise(totalPayablePaise),
      interestRate: String(input.annualRatePct),
      status: 'sanctioned',
      createdById: actor.userId,
      collateralDetails: JSON.stringify({
        collateralClass: input.collateralClass,
        collateralId: input.collateralId ?? null,
        depositAccountId,
        quoteHash,
        policyVersionId: input.policyVersionId,
        lienStatus: 'RESERVED',
      }),
      instalments: {
        create: schedule.map((row) => ({
          instalmentNo: row.instalmentNo,
          dueDate: new Date(`${row.dueDate}T00:00:00.000Z`),
          dueAmount: row.totalDue,
          principalComponent: row.principalComponent,
          interestComponent: row.interestComponent,
          chargesComponent: '0.00',
          status: 'upcoming',
        })),
      },
    },
    include: { instalments: { orderBy: { instalmentNo: 'asc' } } },
  });

  if (depositAccountId) {
    await reserveNidhiDepositInTx(tx, actor, {
      accountId: depositAccountId,
      reservationType: 'PLEDGE_LIEN',
      referenceId: createdLoan.id,
      amount: input.requestedPrincipal,
      status: 'RESERVED',
    });
  }

  return createdLoan;
}

export async function fundNidhiSecuredLoanInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    loanId: string;
    sourceRef: string;
    sequence: number;
    businessDate: string;
    decisionId: string;
    settlementLineId: string;
  },
) {
  await lockSandboxLedger(tx, actor, 'check');
  const loan = await tx.loan.findFirst({
    where: { id: input.loanId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, deletedAt: null },
  });
  if (!loan || loan.status !== 'sanctioned') throw new Error('NIDHI_LOAN_NOT_SANCTIONED');

  const { event } = await postNidhiLoanFundingInTx(tx, actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    settlementLineId: input.settlementLineId,
    loanId: loan.id,
    principal: loan.principal.toFixed(2),
  });

  let updatedDetails = loan.collateralDetails;
  if (loan.collateralDetails) {
    try {
      const parsed = JSON.parse(loan.collateralDetails) as Record<string, unknown>;
      if (typeof parsed.depositAccountId === 'string' && parsed.depositAccountId) {
        await activateNidhiDepositLienInTx(tx, actor, parsed.depositAccountId, loan.id);
      }
      updatedDetails = JSON.stringify({ ...parsed, lienStatus: 'ACTIVE', fundingEventId: event.id });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('NIDHI_')) throw err;
      // keep existing if JSON parse failed
    }
  }

  const updatedLoan = await tx.loan.update({
    where: { id: loan.id },
    data: { status: 'active', voucherRef: event.id, collateralDetails: updatedDetails },
  });
  return { loan: updatedLoan, event };
}

export function classifyNidhiLoanNpa(input: {
  daysOverdue: number;
  monthsInNpa?: number;
  outstandingPrincipal: string;
  isSecured: boolean;
}) {
  const principalPaise = parsePaise(input.outstandingPrincipal);
  if (principalPaise === BigInt(0)) {
    return { bucket: 'STANDARD', ratePct: '0.00', provisionAmount: '0.00' };
  }
  if (input.daysOverdue <= 90) {
    const prov = divRoundHalfUp(principalPaise * BigInt(40), BigInt(10000));
    return { bucket: input.daysOverdue === 0 ? 'STANDARD' : 'SMA', ratePct: '0.40', provisionAmount: formatPaise(prov) };
  }
  const m = input.monthsInNpa ?? 0;
  let bucket = 'SUB_STANDARD';
  let rateBps = BigInt(1500);
  if (m >= 36) {
    bucket = 'DOUBTFUL_D3';
    rateBps = BigInt(10000);
  } else if (m >= 24) {
    bucket = 'DOUBTFUL_D2';
    rateBps = input.isSecured ? BigInt(4000) : BigInt(10000);
  } else if (m >= 12) {
    bucket = 'DOUBTFUL_D1';
    rateBps = input.isSecured ? BigInt(2500) : BigInt(10000);
  }
  const prov = divRoundHalfUp(principalPaise * rateBps, BigInt(10000));
  return { bucket, ratePct: formatPaise(rateBps), provisionAmount: formatPaise(prov) };
}

export async function settleNidhiSecuredLoanInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  input: { loanId: string; releasedById: string },
) {
  await lockSandboxLedger(tx, actor, 'check');
  const loan = await tx.loan.findFirst({
    where: { id: input.loanId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, deletedAt: null },
    include: { instalments: true },
  });
  if (!loan || !['active', 'overdue'].includes(loan.status)) {
    throw new Error('NIDHI_LOAN_NOT_ACTIVE_FOR_SETTLEMENT');
  }
  if ((loan.outstandingPrincipal ?? loan.principal).gt(0)) {
    throw new Error('NIDHI_LOAN_OUTSTANDING_PRINCIPAL_REMAINS');
  }
  const unpaid = loan.instalments.some((i) => i.status !== 'paid' && i.status !== 'waived');
  if (unpaid) throw new Error('NIDHI_LOAN_UNPAID_INSTALMENTS_REMAIN');

  let updatedDetails = loan.collateralDetails;
  if (loan.collateralDetails) {
    try {
      const parsed = JSON.parse(loan.collateralDetails) as Record<string, unknown>;
      if (typeof parsed.depositAccountId === 'string' && parsed.depositAccountId) {
        await releaseNidhiDepositReservationInTx(tx, actor, {
          accountId: parsed.depositAccountId,
          reservationType: 'PLEDGE_LIEN',
          referenceId: loan.id,
          terminalStatus: 'RELEASED',
          releaseRef: `loan-release:${loan.id}`,
        });
      }
      updatedDetails = JSON.stringify({ ...parsed, lienStatus: 'RELEASED', releasedAt: new Date().toISOString() });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('NIDHI_')) throw err;
      // ignore if JSON parse failed
    }
  }

  await tx.goldLoanCollateral.updateMany({
    where: { loanId: loan.id, tenantId: actor.tenantId, releaseStatus: 'pledged' },
    data: { releaseStatus: 'released', releasedAt: new Date() },
  });
  await tx.propertyCollateral.updateMany({
    where: { loanId: loan.id, tenantId: actor.tenantId, mortgageStatus: 'mortgaged' },
    data: { mortgageStatus: 'released', releasedAt: new Date(), releasedBy: input.releasedById },
  });

  return tx.loan.update({
    where: { id: loan.id },
    data: { status: 'closed', closedAt: new Date(), closureType: 'settled', collateralDetails: updatedDetails },
  });
}
