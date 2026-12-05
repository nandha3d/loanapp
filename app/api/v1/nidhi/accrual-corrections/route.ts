import type { NextRequest } from 'next/server';
import { fail, ok } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { listNidhiAccrualCorrections } from '@/lib/nidhi/deposits/accrualCorrections';
import { getNidhiEdition } from '@/lib/nidhi/edition';

export async function GET(request: NextRequest) {
  if (!getNidhiEdition()) return fail('NIDHI_ROUTE_DISABLED', 404);
  const auth = await requireMobileContext(request);
  if (auth.response) return auth.response;
  if (!auth.context.branchId) return fail('NIDHI_SCOPE_DENIED', 403);
  const accountId = request.nextUrl.searchParams.get('accountId') || undefined;
  try {
    const rows = await listNidhiAccrualCorrections(
      { ...auth.context, branchId: auth.context.branchId },
      accountId,
    );
    return ok(rows);
  } catch (error) {
    if (error instanceof Error && error.message === 'NIDHI_POLICY_AUTHORITY_DENIED') {
      return fail(error.message, 403);
    }
    return fail('NIDHI_ACCRUAL_CORRECTION_READ_FAILED', 500);
  }
}
