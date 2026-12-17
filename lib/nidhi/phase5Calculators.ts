import { computeRdEqualMonthComparison } from './phase4Calculators';

/**
 * Pure comparator helper distinguishing conditional equal-month figures (+15/+140/+635 for 12/24/36m)
 * from actual/365 runtime maturity (RD-V2 12,516.00). Covers P5-14-AC13A..B.
 */
export function evaluateRdComparatorParity() {
  const vectors = [
    { months: 12, annualRatePct: '9.00', sourceMaturity: '12600.00', expectedDiff: '15.00' },
    { months: 24, annualRatePct: '10.00', sourceMaturity: '26640.00', expectedDiff: '140.00' },
    { months: 36, annualRatePct: '11.00', sourceMaturity: '42740.00', expectedDiff: '635.00' },
  ].map((row) => {
    const equalMonth = computeRdEqualMonthComparison({
      monthlyInstallment: '1000.00',
      months: row.months,
      annualRatePct: row.annualRatePct,
      sourceMaturity: row.sourceMaturity,
    });
    return {
      months: row.months,
      monthlyInstallment: '1000.00',
      annualRatePct: row.annualRatePct,
      method: 'EQUAL_MONTH_CONDITIONAL' as const,
      sourceMaturity: row.sourceMaturity,
      engineCalculatedMaturity: equalMonth.calculatedMaturity,
      varianceSourceMinusEngine: equalMonth.varianceSourceMinusEngine,
      matchesConditionalVariance: equalMonth.varianceSourceMinusEngine === row.expectedDiff,
    };
  });

  return {
    comparable: false as const,
    summaryNote:
      'Conditional equal-month figures (12,585/26,500/42,105 -> +15/+140/+635 variance) use SIMPLE_EQUAL_MONTH formula and are NOT interchangeable with RD-V2 actual/365 maturity (12,516.00).',
    equalMonthVectors: vectors,
    actual365ReferenceVector: {
      vectorId: 'RD-V2',
      method: 'ACTUAL_365_DAILY_CASHFLOW',
      maturityAmount: '12516.00',
    },
  };
}

export function evaluateHostedBuildParity(input: {
  localBuildSha: string;
  localMigrationVersion: string;
  hostedBuildSha?: string | null;
  hostedMigrationVersion?: string | null;
  hostedSmokePassed?: boolean;
}) {
  if (!input.hostedBuildSha || !input.hostedMigrationVersion) {
    return {
      status: 'LOCAL_ONLY' as const,
      matches: false,
      reason: 'No hosted deployment metadata recorded; verification scope is local sandbox only.',
    };
  }
  if (
    input.hostedBuildSha !== input.localBuildSha ||
    input.hostedMigrationVersion !== input.localMigrationVersion
  ) {
    return {
      status: 'HOSTED_MISMATCHED' as const,
      matches: false,
      reason: `Hosted build/migration (${input.hostedBuildSha}/${input.hostedMigrationVersion}) differs from local (${input.localBuildSha}/${input.localMigrationVersion}).`,
    };
  }
  if (!input.hostedSmokePassed) {
    return {
      status: 'HOSTED_UNVERIFIED' as const,
      matches: true,
      reason: 'Build & migration match, but hosted smoke execution is not yet witnessed.',
    };
  }
  return {
    status: 'HOSTED_VALIDATED' as const,
    matches: true,
    reason: 'Hosted build SHA, migration version, and smoke execution match verified local build.',
  };
}
