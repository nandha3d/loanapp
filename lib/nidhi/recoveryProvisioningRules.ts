import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from './approvalIntent';

const RecDecimal = Prisma.Decimal.clone({ precision: 34 });

export type AgingBucket = 'CURRENT' | '1-30' | '31-60' | '61-90' | '90+';
export type NidhiAssetClass =
  | 'STANDARD'
  | 'SUB_STANDARD'
  | 'DOUBTFUL_1'
  | 'DOUBTFUL_2'
  | 'DOUBTFUL_3'
  | 'LOSS';

export const PROVISION_RATES_PCT: Record<NidhiAssetClass, string> = {
  STANDARD: '0.40',
  SUB_STANDARD: '10.00',
  DOUBTFUL_1: '20.00',
  DOUBTFUL_2: '30.00',
  DOUBTFUL_3: '100.00',
  LOSS: '100.00',
};

export function computeArrearsAgingBucket(daysPastDue: number): AgingBucket {
  if (daysPastDue <= 0) return 'CURRENT';
  if (daysPastDue <= 30) return '1-30';
  if (daysPastDue <= 60) return '31-60';
  if (daysPastDue <= 90) return '61-90';
  return '90+';
}

export function computeNidhiAssetClassification(daysPastDue: number): {
  assetClass: NidhiAssetClass;
  provisionRatePct: string;
  agingBucket: AgingBucket;
  basisNote: string;
} {
  const agingBucket = computeArrearsAgingBucket(daysPastDue);
  let assetClass: NidhiAssetClass = 'STANDARD';
  if (daysPastDue > 1095) assetClass = 'LOSS';
  else if (daysPastDue > 730) assetClass = 'DOUBTFUL_3';
  else if (daysPastDue > 365) assetClass = 'DOUBTFUL_2';
  else if (daysPastDue > 180) assetClass = 'DOUBTFUL_1';
  else if (daysPastDue > 90) assetClass = 'SUB_STANDARD';

  return {
    assetClass,
    provisionRatePct: PROVISION_RATES_PCT[assetClass],
    agingBucket,
    basisNote: 'Nidhi statutory synthetic classification vector (pending CA/CS signature)',
  };
}

export function computeProvisionDelta(input: {
  outstandingPrincipal: string;
  provisionRatePct: string;
  previousProvision: string;
}) {
  const principal = new RecDecimal(input.outstandingPrincipal);
  const rate = new RecDecimal(input.provisionRatePct);
  const previous = new RecDecimal(input.previousProvision);
  const target = principal.times(rate).div(100).toDecimalPlaces(2, RecDecimal.ROUND_HALF_UP);
  const delta = target.minus(previous).toDecimalPlaces(2, RecDecimal.ROUND_HALF_UP);

  return {
    targetProvision: target.toFixed(2),
    previousProvision: previous.toFixed(2),
    delta: delta.toFixed(2),
    direction: delta.gt(0) ? ('CHARGE' as const) : delta.lt(0) ? ('REVERSAL' as const) : ('NONE' as const),
  };
}

export const recoveryFollowUpSchema = z.object({
  caseId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  loanId: nidhiReference,
  templateCode: z.enum(['SOFT_REMINDER_SMS', 'OVERDUE_NOTICE_15D', 'STATUTORY_DEMAND_NOTICE']),
  contactedAt: z.iso.date(),
  outcome: z.enum(['CONTACTED', 'PROMISED_TO_PAY', 'NO_RESPONSE', 'DISPUTE_RAISED']),
  notes: z.string().trim().min(3).max(255),
}).strict();

export const otsSettlementSchema = z.object({
  loanId: nidhiReference,
  settlementType: z.enum(['OTS', 'WRITE_OFF']),
  approvedSettlementAmount: nidhiMoney,
  waiverAmount: nidhiMoney,
  reason: z.string().trim().min(5).max(500),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export const trackedExportSchema = z.object({
  reportType: z.enum([
    'AGED_ARREARS',
    'PROVISIONING_REGISTER',
    'PNL_STATEMENT',
    'BALANCE_SHEET',
    'NDH3_WORKPAPER',
  ]),
  asOfDate: z.iso.date(),
  branchId: nidhiReference,
  maskSensitiveFields: z.boolean().default(true),
}).strict();

export function buildExportArtifactDigest(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
