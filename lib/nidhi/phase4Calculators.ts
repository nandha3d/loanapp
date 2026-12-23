import { Prisma } from '@prisma/client';

const P4Decimal = Prisma.Decimal.clone({ precision: 34 });

export type Phase4ProductKind = 'FD' | 'RD' | 'SAVINGS' | 'LENDING';

export function roundHalfUp2(val: Prisma.Decimal): Prisma.Decimal {
  return new P4Decimal(val.toFixed(2, Prisma.Decimal.ROUND_HALF_UP));
}

export function formatPaise2(val: string | number | Prisma.Decimal): string {
  return roundHalfUp2(new P4Decimal(val)).toFixed(2);
}

/**
 * Pure FD-V1..FD-V4 authoritative calculation vector helper.
 * Supports SIMPLE_EQUAL_MONTHS and SIMPLE_ACTUAL_365 without floating-point drift.
 */
export function computeFdVectorSummary(input: {
  principal: string;
  annualRatePct: string;
  tenureMonths?: number;
  eligibleDays?: number;
  method: 'SIMPLE_EQUAL_MONTHS' | 'SIMPLE_ACTUAL_365';
  payoutFrequency: 'AT_MATURITY' | 'MONTHLY';
  priorInterestPaid?: string;
  withholdingAmount?: string;
}) {
  const principal = new P4Decimal(input.principal);
  const rate = new P4Decimal(input.annualRatePct);
  const priorPaid = new P4Decimal(input.priorInterestPaid ?? '0.00');
  const tax = new P4Decimal(input.withholdingAmount ?? '0.00');
  if (principal.lte(0)) throw new Error('NIDHI_FD_PRINCIPAL_POSITIVE_REQUIRED');
  if (rate.lt(0)) throw new Error('NIDHI_FD_RATE_NEGATIVE');

  let grossInterest: Prisma.Decimal;
  const periodicInstallments: string[] = [];

  if (input.method === 'SIMPLE_EQUAL_MONTHS') {
    const months = Number(input.tenureMonths ?? 0);
    if (!Number.isInteger(months) || months <= 0) {
      throw new Error('NIDHI_FD_TENURE_MONTHS_REQUIRED');
    }
    grossInterest = roundHalfUp2(principal.mul(rate).mul(months).div(1200));
    if (input.payoutFrequency === 'MONTHLY') {
      const exactMonthly = principal.mul(rate).div(1200);
      const baseMonthly = roundHalfUp2(exactMonthly);
      let running = new P4Decimal(0);
      for (let i = 1; i <= months; i++) {
        if (i < months) {
          periodicInstallments.push(baseMonthly.toFixed(2));
          running = running.plus(baseMonthly);
        } else {
          const residual = roundHalfUp2(grossInterest.minus(running));
          periodicInstallments.push(residual.toFixed(2));
        }
      }
    }
  } else {
    const days = Number(input.eligibleDays ?? 0);
    if (!Number.isInteger(days) || days < 0) {
      throw new Error('NIDHI_FD_ELIGIBLE_DAYS_REQUIRED');
    }
    grossInterest = roundHalfUp2(principal.mul(rate).mul(days).div(36500));
  }

  const remainingInterest = roundHalfUp2(
    Prisma.Decimal.max(new P4Decimal(0), grossInterest.minus(priorPaid)),
  );
  const maturityPrincipal = roundHalfUp2(principal);
  const maturityGrossSettlement = roundHalfUp2(maturityPrincipal.plus(remainingInterest));
  const netSettlement = roundHalfUp2(
    Prisma.Decimal.max(new P4Decimal(0), maturityGrossSettlement.minus(tax)),
  );

  return {
    principal: principal.toFixed(2),
    annualRatePct: rate.toFixed(2),
    grossInterest: grossInterest.toFixed(2),
    priorInterestPaid: priorPaid.toFixed(2),
    remainingInterest: remainingInterest.toFixed(2),
    maturityGrossSettlement: maturityGrossSettlement.toFixed(2),
    withholdingAmount: tax.toFixed(2),
    netSettlement: netSettlement.toFixed(2),
    periodicInstallments,
  };
}

/**
 * Pure RD-V1..RD-V5 allocation & equal-month comparison calculator.
 */
export function computeRdEqualMonthComparison(input: {
  monthlyInstallment: string;
  months: number;
  annualRatePct: string;
  sourceMaturity: string;
}) {
  const m = new P4Decimal(input.monthlyInstallment);
  const rate = new P4Decimal(input.annualRatePct);
  const months = input.months;
  if (m.lte(0) || !Number.isInteger(months) || months <= 0) {
    throw new Error('NIDHI_RD_VECTOR_INVALID');
  }
  const scheduledPrincipal = roundHalfUp2(m.mul(months));
  const monthFactor = new P4Decimal((months * (months + 1)) / 2);
  const interest = roundHalfUp2(m.mul(rate.div(100)).mul(monthFactor).div(12));
  const calculatedMaturity = roundHalfUp2(scheduledPrincipal.plus(interest));
  const sourceMaturity = roundHalfUp2(new P4Decimal(input.sourceMaturity));
  const varianceSourceMinusEngine = roundHalfUp2(sourceMaturity.minus(calculatedMaturity));
  return {
    scheduledPrincipal: scheduledPrincipal.toFixed(2),
    calculatedInterest: interest.toFixed(2),
    calculatedMaturity: calculatedMaturity.toFixed(2),
    sourceMaturity: sourceMaturity.toFixed(2),
    varianceSourceMinusEngine: varianceSourceMinusEngine.toFixed(2),
  };
}

/**
 * Pure SAV-V1..SAV-V4 balance & interest calculators.
 * Never double-subtracts unposted pending deposits.
 */
export function computeSavingsBalances(input: {
  postedBalance: string;
  unclearedPendingNotPosted?: string;
  unclearedPostedAmount?: string;
  holdAmount: string;
  minMaintainedBalance?: string;
}) {
  const posted = new P4Decimal(input.postedBalance);
  const pendingSeparate = new P4Decimal(input.unclearedPendingNotPosted ?? '0.00');
  const unclearedInPosted = new P4Decimal(input.unclearedPostedAmount ?? '0.00');
  const hold = new P4Decimal(input.holdAmount);
  const minRetained = new P4Decimal(input.minMaintainedBalance ?? '0.00');

  const clearedPosted = roundHalfUp2(posted.minus(unclearedInPosted));
  const availableBeforeMin = roundHalfUp2(
    Prisma.Decimal.max(new P4Decimal(0), clearedPosted.minus(hold)),
  );
  const maxWithdrawable = roundHalfUp2(
    Prisma.Decimal.max(new P4Decimal(0), clearedPosted.minus(hold).minus(minRetained)),
  );

  return {
    postedBalance: posted.toFixed(2),
    pendingIncomingBalance: pendingSeparate.toFixed(2),
    clearedBalance: clearedPosted.toFixed(2),
    holdAmount: hold.toFixed(2),
    minMaintainedBalance: minRetained.toFixed(2),
    availableBalance: availableBeforeMin.toFixed(2),
    maxWithdrawable: maxWithdrawable.toFixed(2),
  };
}

export function computeSavingsActual365Interest(input: {
  eligibleBalance: string;
  annualRatePct: string;
  days: number;
  withholdingPct?: string;
}) {
  const bal = new P4Decimal(input.eligibleBalance);
  const rate = new P4Decimal(input.annualRatePct);
  const taxPct = new P4Decimal(input.withholdingPct ?? '0.00');
  if (bal.lt(0) || rate.lt(0) || !Number.isInteger(input.days) || input.days < 0) {
    throw new Error('NIDHI_SAVINGS_INTEREST_INPUT_INVALID');
  }
  const gross = roundHalfUp2(bal.mul(rate).mul(input.days).div(36500));
  const tax = roundHalfUp2(gross.mul(taxPct).div(100));
  const net = roundHalfUp2(gross.minus(tax));
  return {
    grossInterest: gross.toFixed(2),
    taxAmount: tax.toFixed(2),
    netInterest: net.toFixed(2),
  };
}

/**
 * Pure LON-V1..LON-V4 secured lending capacity, allocation & settlement calculators.
 */
export function computeSecuredLoanEligibility(input: {
  recognizedCollateralValue: string;
  maxLtvPct: string;
  memberHeadroom: string;
  schemeMaxPrincipal: string;
  requestedPrincipal: string;
}) {
  const colVal = new P4Decimal(input.recognizedCollateralValue);
  const ltvPct = new P4Decimal(input.maxLtvPct);
  const headroom = new P4Decimal(input.memberHeadroom);
  const schemeMax = new P4Decimal(input.schemeMaxPrincipal);
  const requested = new P4Decimal(input.requestedPrincipal);

  const ltvCap = roundHalfUp2(colVal.mul(ltvPct).div(100));
  const maxPermitted = roundHalfUp2(Prisma.Decimal.min(ltvCap, headroom, schemeMax));
  const allowed = requested.gt(0) && requested.lte(maxPermitted);

  return {
    ltvCap: ltvCap.toFixed(2),
    memberHeadroom: headroom.toFixed(2),
    schemeMaxPrincipal: schemeMax.toFixed(2),
    maxPermitted: maxPermitted.toFixed(2),
    requestedPrincipal: requested.toFixed(2),
    allowed,
    rejectionReason: allowed
      ? null
      : requested.lte(0)
        ? 'NIDHI_LOAN_AMOUNT_POSITIVE_REQUIRED'
        : 'NIDHI_LOAN_EXCEEDS_PERMITTED_MAXIMUM',
  };
}

export function allocateLoanRepaymentInterestFirst(input: {
  principalOutstanding: string;
  accruedInterestOutstanding: string;
  chargesOutstanding?: string;
  receiptAmount: string;
  allowPrincipalReduction?: boolean;
}) {
  const prin = new P4Decimal(input.principalOutstanding);
  const intr = new P4Decimal(input.accruedInterestOutstanding);
  const chg = new P4Decimal(input.chargesOutstanding ?? '0.00');
  const receipt = new P4Decimal(input.receiptAmount);
  if (receipt.lte(0)) throw new Error('NIDHI_REPAYMENT_POSITIVE_REQUIRED');

  let rem = receipt;
  const chargesPaid = roundHalfUp2(Prisma.Decimal.min(rem, chg));
  rem = rem.minus(chargesPaid);

  const interestPaid = roundHalfUp2(Prisma.Decimal.min(rem, intr));
  rem = rem.minus(interestPaid);

  const allowPrin = input.allowPrincipalReduction ?? true;
  const principalPaid = allowPrin
    ? roundHalfUp2(Prisma.Decimal.min(rem, prin))
    : new P4Decimal(0);
  rem = rem.minus(principalPaid);

  const nextPrincipal = roundHalfUp2(prin.minus(principalPaid));
  const nextInterest = roundHalfUp2(intr.minus(interestPaid));
  const nextCharges = roundHalfUp2(chg.minus(chargesPaid));

  return {
    chargesPaid: chargesPaid.toFixed(2),
    interestPaid: interestPaid.toFixed(2),
    principalPaid: principalPaid.toFixed(2),
    unappliedExcess: roundHalfUp2(rem).toFixed(2),
    nextPrincipalOutstanding: nextPrincipal.toFixed(2),
    nextInterestOutstanding: nextInterest.toFixed(2),
    nextChargesOutstanding: nextCharges.toFixed(2),
  };
}

export type ProductReadinessAssessment = {
  product: Phase4ProductKind;
  enabled: boolean;
  publicationReady: boolean;
  originationReady: boolean;
  servicingReady: boolean;
  activeVersionCount: number;
  scheduledFutureCount: number;
  activeAccountCount: number;
  blockers: Array<{ code: string; reason: string; ownerRole: string; route: string }>;
  productionFinancialExecution: false;
};
