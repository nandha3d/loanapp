import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { computeDayCloseSummary } from '@/lib/nidhi/teller';

const previewSchema = z.object({
  openingCash: z.string().min(1),
  cashReceipts: z.string().min(1),
  agentHandoverIn: z.string().min(1),
  cashDisbursals: z.string().min(1),
  vaultReturnOut: z.string().min(1),
  counts: z.array(
    z.object({
      denomination: z.number().int().positive(),
      pieceCount: z.number().int().nonnegative(),
    }),
  ).min(1),
  unverifiedUpiCount: z.number().int().nonnegative().optional(),
  pendingHandoverCount: z.number().int().nonnegative().optional(),
  offlineExceptionCount: z.number().int().nonnegative().optional(),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId) return fail('Forbidden', 403);

  const parsed = previewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid day-close preview request', 400);

  try {
    const summary = computeDayCloseSummary(parsed.data);
    return ok(summary);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Day-close preview rejected', 422);
  }
}
