/**
 * Pure Calibrated 30-Day Arrears Recovery Forecaster & Probability Radar (ILP-REQ-025).
 * Replaces placeholder/fake `₹0.00` or uniform `100% High Probability` outputs.
 * When historical observations fall below the calibration floor, explicitly returns
 * `insufficientData: true` rather than fabricating confidence.
 */

export interface HistoricalInstalmentSample {
  paid: boolean;
  onTime: boolean;
}

export interface ScheduledBucketInput {
  weekIndex: 1 | 2 | 3 | 4;
  scheduledDue: number;
}

export interface BorrowerProbabilityInput {
  borrowerCount: number;
  punctualityRatio: number; // 0..1
}

export interface RecoveryForecastOutput {
  insufficientData: boolean;
  minSampleFloor: number;
  observedSamples: number;
  historicalRecoveryRate: number | null;
  totalScheduled30d: number;
  totalProjected30d: number | null;
  weeks: Array<{
    week: 1 | 2 | 3 | 4;
    label: string;
    scheduledDue: number;
    projectedRecovery: number | null;
  }>;
  probabilityRadar: {
    high: number;   // > 80%
    medium: number; // 40..80%
    low: number;    // < 40%
  };
}

export const DEFAULT_FORECAST_MIN_SAMPLES = 30;

export function computeCalibratedRecoveryForecast(input: {
  history: HistoricalInstalmentSample[];
  scheduledBuckets: ScheduledBucketInput[];
  borrowers: BorrowerProbabilityInput[];
  minSampleFloor?: number;
}): RecoveryForecastOutput {
  const minSampleFloor = input.minSampleFloor ?? DEFAULT_FORECAST_MIN_SAMPLES;
  const observedSamples = input.history.length;

  const bucketMap = new Map<1 | 2 | 3 | 4, number>([
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
  ]);
  for (const b of input.scheduledBuckets) {
    const cur = bucketMap.get(b.weekIndex) ?? 0;
    bucketMap.set(b.weekIndex, Math.round((cur + Math.max(0, b.scheduledDue)) * 100) / 100);
  }

  const totalScheduled30d = Math.round(
    Array.from(bucketMap.values()).reduce((s, v) => s + v, 0) * 100,
  ) / 100;

  // Probability radar from real observed punctuality ratios
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const b of input.borrowers) {
    const r = Math.min(1, Math.max(0, b.punctualityRatio));
    if (r >= 0.8) high += b.borrowerCount;
    else if (r >= 0.4) medium += b.borrowerCount;
    else low += b.borrowerCount;
  }

  if (observedSamples < minSampleFloor) {
    return {
      insufficientData: true,
      minSampleFloor,
      observedSamples,
      historicalRecoveryRate: null,
      totalScheduled30d,
      totalProjected30d: null,
      weeks: ([1, 2, 3, 4] as const).map((w) => ({
        week: w,
        label: `Week ${w}`,
        scheduledDue: bucketMap.get(w) ?? 0,
        projectedRecovery: null,
      })),
      probabilityRadar: { high, medium, low },
    };
  }

  const paidCount = input.history.filter((h) => h.paid).length;
  const recoveryRate = Math.round((paidCount / observedSamples) * 10000) / 10000;

  // Compute exact paise weights per week summing strictly to totalProjected30d
  const weekCents = ([1, 2, 3, 4] as const).map((w) => ({
    week: w,
    scheduledDue: bucketMap.get(w) ?? 0,
    projectedCents: Math.round((bucketMap.get(w) ?? 0) * 100 * recoveryRate),
  }));
  const totalProjectedCents = weekCents.reduce((s, w) => s + w.projectedCents, 0);

  return {
    insufficientData: false,
    minSampleFloor,
    observedSamples,
    historicalRecoveryRate: recoveryRate,
    totalScheduled30d,
    totalProjected30d: totalProjectedCents / 100,
    weeks: weekCents.map((w) => ({
      week: w.week,
      label: `Week ${w.week}`,
      scheduledDue: w.scheduledDue,
      projectedRecovery: w.projectedCents / 100,
    })),
    probabilityRadar: { high, medium, low },
  };
}
