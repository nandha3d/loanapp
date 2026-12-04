import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { quoteNidhiSecuredLoanFromServer } from '@/lib/nidhi/lending';

const quoteSchema = z.object({
  customerId: z.string().min(1),
  collateralClass: z.enum(['GOLD', 'PROPERTY', 'FD_LIEN']),
  collateralId: z.string().min(1).optional(),
  requestedPrincipal: z.string().regex(/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/),
  tenureMonths: z.number().int().positive(),
  annualRatePct: z.number().nonnegative(),
  startDate: z.string().optional(),
  fdMaturityDate: z.string().optional().nullable(),
  fdAlreadyLiened: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId) return fail('Forbidden', 403);

  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid loan quote request', 400);

  const startDate = parsed.data.startDate ? new Date(parsed.data.startDate) : new Date();
  if (Number.isNaN(startDate.getTime())) return fail('Invalid start date', 400);

  try {
    const result = await quoteNidhiSecuredLoanFromServer(
      { tenantId: ctx.tenantId, appType: ctx.appType, branchId: ctx.branchId },
      {
        ...parsed.data,
        startDate,
        fdMaturityDate: parsed.data.fdMaturityDate ? new Date(parsed.data.fdMaturityDate) : null,
      },
    );
    return ok(result);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Loan quote rejected', 422);
  }
}
