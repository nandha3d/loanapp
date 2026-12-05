import type { NextRequest } from 'next/server';
import { fail, ok, parseCursorPaging } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { formatBusinessDate } from '@/lib/businessTime';
import { listNidhiMaturities, nidhiMaturityFilters } from '@/lib/nidhi/deposits/maturities';
import { getNidhiEdition } from '@/lib/nidhi/edition';

export async function GET(request: NextRequest) {
  if (!getNidhiEdition()) return fail('NIDHI_ROUTE_DISABLED', 404);
  const auth = await requireMobileContext(request);
  if (auth.response) return auth.response;
  if (!auth.context.branchId) return fail('NIDHI_SCOPE_DENIED', 403);
  const { searchParams } = request.nextUrl;
  const today = formatBusinessDate(new Date());
  const asOf = searchParams.get('asOf') || today;
  const filters = nidhiMaturityFilters.safeParse({
    ...parseCursorPaging(request.url),
    asOf,
    through: searchParams.get('through') || asOf,
    query: searchParams.get('q') ?? '',
    kind: searchParams.get('kind') || undefined,
  });
  if (!filters.success || asOf > today) return fail('NIDHI_MATURITY_FILTER_INVALID', 400);
  try {
    const result = await listNidhiMaturities({ ...auth.context, branchId: auth.context.branchId }, filters.data);
    return ok(result.rows, { limit: filters.data.limit, nextCursor: result.nextCursor });
  } catch (error) {
    if (error instanceof Error && error.message === 'NIDHI_POLICY_AUTHORITY_DENIED') return fail(error.message, 403);
    return fail('NIDHI_MATURITY_READ_FAILED', 500);
  }
}
