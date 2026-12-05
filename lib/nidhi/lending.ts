import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { contractedDepositQuote, scopedDepositAccount } from './deposits/accounts';
import { depositCalendarDay } from './deposits/calculation';
import { requireNidhiMember } from './membership/members';
import { NIDHI_APP_TYPE } from './edition';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from './policyStore';
import { nidhiPostingIntentRef, postNidhiSandboxEventInTx } from '@/lib/accounting/nidhiLedger';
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
