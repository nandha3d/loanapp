import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { buildNidhiComplianceSnapshot } from '@/lib/nidhi/reports';

const snapshotSchema = z.object({
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memberCount: z.number().int().nonnegative(),
  paidUpEquityShareCapital: z.string().min(1),
  netOwnedFunds: z.string().min(1),
  currentDepositsOutstanding: z.string().min(1),
  eligibleUnencumberedReserve: z.string().min(1),
  reserveReferenceDate: z.string().nullable(),
  reserveReferenceAgeDays: z.number().int().nonnegative().nullable(),
  npaGrossAmount: z.string().min(1),
  npaProvisionHeld: z.string().min(1),
  nofDepositMultiplier: z.number().int().positive().optional(),
  minReservePct: z.number().int().positive().optional(),
  signedCaInputsPresent: z.boolean(),
  policyVersionStatus: z.enum(['draft', 'approved', 'expired']),
  policyVersionCode: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId) return fail('Forbidden', 403);

  const parsed = snapshotSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid compliance snapshot request', 400);

  try {
    const snapshot = buildNidhiComplianceSnapshot(parsed.data);
    return ok(snapshot);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Compliance snapshot rejected', 422);
  }
}
