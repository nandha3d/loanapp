import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';

export const DepositDecimal = Prisma.Decimal.clone({ precision: 40 });
export const depositKind = z.enum(['FD', 'RD']);
export type DepositKind = z.infer<typeof depositKind>;
export const depositMonths = z.number().int().min(1).max(120);
export const depositRate = z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/)
  .transform((rate) => new DepositDecimal(rate).toFixed(6));
const amount = nidhiMoney.transform((value) => new DepositDecimal(value).toFixed(2));
const band = z.object({
  minMonths: depositMonths,
  maxMonths: depositMonths,
  minAmount: amount,
  maxAmount: amount,
  annualRate: depositRate,
}).strict();

export const depositTerms = z.object({
  currency: z.literal('INR'),
  minimumMonths: depositMonths,
  maximumMonths: depositMonths,
  minimumAmount: amount,
  maximumAmount: amount,
  rateBands: z.array(band).min(1).max(64),
  calculation: z.enum(['SIMPLE_ACTUAL_365', 'SIMPLE_EQUAL_MONTHS', 'COMPOUND_QUARTERLY_ACTUAL_365']),
  rounding: z.enum(['HALF_UP', 'HALF_EVEN']),
  contributionFrequency: z.enum(['LUMP_SUM', 'MONTHLY', 'DAILY']),
  firstContribution: z.enum(['OPENING', 'NEXT_DUE']),
  payoutFrequency: z.enum(['MATURITY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY']),
  monthEnd: z.enum(['CLAMP', 'PRESERVE_END']),
  calendar: z.object({
    version: nidhiReference,
    holidays: z.array(z.iso.date()).max(1500),
    nonWorkingWeekdays: z.array(z.number().int().min(0).max(6)).max(6),
    maturityShift: z.enum(['NONE', 'NEXT_WORKING_DAY']),
    contributionHolidays: z.enum(['INCLUDE', 'SKIP']),
  }).strict(),
  partialContributions: z.boolean(),
  earlyContributions: z.boolean(),
  lateContributions: z.boolean(),
  settlementPolicy: z.object({
    taxTreatment: z.literal('SYNTHETIC_NO_WITHHOLDING'),
    evidenceHash: nidhiEvidenceHash,
    prematureClosure: z.object({
      minLockInMonths: z.number().int().min(0).max(120),
      noInterestBeforeMonths: z.number().int().min(0).max(120),
      penaltyRateReductionPct: depositRate,
      elapsedRates: z.array(z.object({ fromMonths: depositMonths, toMonths: depositMonths, annualRate: depositRate }).strict()).max(120),
    }).strict().optional(),
  }).strict().optional(),
  closurePolicyRef: nidhiReference,
  taxPolicyRef: nidhiReference,
  disclosureVersionRef: nidhiReference,
}).strict().transform((terms) => ({
  ...terms,
  rateBands: terms.rateBands.sort((a, b) => a.minMonths - b.minMonths ||
    new DepositDecimal(a.minAmount).comparedTo(b.minAmount) || a.maxMonths - b.maxMonths),
  calendar: { ...terms.calendar, holidays: [...new Set(terms.calendar.holidays)].sort(),
    nonWorkingWeekdays: [...new Set(terms.calendar.nonWorkingWeekdays)].sort((a, b) => a - b) },
}));
export type NidhiDepositTerms = z.output<typeof depositTerms>;

export function validateDepositTerms(
  kind: DepositKind, terms: NidhiDepositTerms,
  limits: { minimumFdMonths: number; minimumRdMonths: number; maximumMonths: number; maximumRate: Prisma.Decimal },
) {
  const minimum = new DepositDecimal(terms.minimumAmount);
  const maximum = new DepositDecimal(terms.maximumAmount);
  if (!minimum.gt(0) || maximum.lt(minimum) || terms.minimumMonths > terms.maximumMonths) {
    throw new Error('NIDHI_DEPOSIT_PRODUCT_RANGE');
  }
  if (terms.minimumMonths < (kind === 'FD' ? limits.minimumFdMonths : limits.minimumRdMonths) ||
      terms.maximumMonths > limits.maximumMonths) throw new Error('NIDHI_DEPOSIT_TENURE_LIMIT');
  if (kind === 'FD' ? (terms.contributionFrequency !== 'LUMP_SUM' || terms.partialContributions ||
      terms.earlyContributions || terms.lateContributions || terms.firstContribution !== 'OPENING') :
    (terms.contributionFrequency === 'LUMP_SUM' || terms.calculation !== 'SIMPLE_ACTUAL_365' || terms.payoutFrequency !== 'MATURITY')) {
    throw new Error('NIDHI_DEPOSIT_TERMS_UNSUPPORTED');
  }
  const closure = terms.settlementPolicy?.prematureClosure;
  if (closure) {
    if (closure.minLockInMonths > closure.noInterestBeforeMonths || new DepositDecimal(closure.penaltyRateReductionPct).gt(limits.maximumRate)) {
      throw new Error('NIDHI_DEPOSIT_CLOSURE_RULE_INVALID');
    }
    const elapsed = closure.elapsedRates.toSorted((left, right) => left.fromMonths - right.fromMonths);
    if (elapsed.some((rate, index) => rate.fromMonths > rate.toMonths ||
        new DepositDecimal(rate.annualRate).gt(limits.maximumRate) || (index > 0 && elapsed[index - 1].toMonths >= rate.fromMonths))) {
      throw new Error('NIDHI_DEPOSIT_CLOSURE_RATE_INVALID');
    }
  }
  for (const band of terms.rateBands) {
    if (band.minMonths < terms.minimumMonths || band.maxMonths > terms.maximumMonths || band.maxMonths < band.minMonths ||
        new DepositDecimal(band.minAmount).lt(minimum) || new DepositDecimal(band.maxAmount).gt(maximum) ||
        new DepositDecimal(band.maxAmount).lt(band.minAmount)) throw new Error('NIDHI_DEPOSIT_RATE_BAND_RANGE');
    if (new DepositDecimal(band.annualRate).gt(limits.maximumRate)) throw new Error('NIDHI_DEPOSIT_RATE_LIMIT');
  }
  for (let month = terms.minimumMonths; month <= terms.maximumMonths; month++) {
    const bands = terms.rateBands.filter((slab) => slab.minMonths <= month && month <= slab.maxMonths)
      .sort((a, b) => new DepositDecimal(a.minAmount).comparedTo(b.minAmount));
    let next = minimum;
    for (const slab of bands) {
      if (!next.eq(slab.minAmount)) throw new Error('NIDHI_DEPOSIT_RATE_BAND_AMBIGUOUS');
      next = new DepositDecimal(slab.maxAmount).plus('0.01');
    }
    if (!next.eq(maximum.plus('0.01'))) throw new Error('NIDHI_DEPOSIT_RATE_BAND_INCOMPLETE');
  }
}
