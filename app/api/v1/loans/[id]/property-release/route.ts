import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { serviceCollateral } from '@/lib/collateralServicing';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  const { id: loanId } = await params;

  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);
  try {
    const status = await prisma.$transaction(tx => serviceCollateral(tx, ctx, loanId, {
      kind: 'property',
    }));
    if (status === 'missing') return fail('Property collateral not found for this loan', 404);
    if (status === 'invalid') return fail('Invalid request', 400);
    if (status === 'blocked') return fail('Conflict', 409);
    return ok({ success: true, status });
  } catch {
    return fail('Collateral update failed', 500);
  }
}
