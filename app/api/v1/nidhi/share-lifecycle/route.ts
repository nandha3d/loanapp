import type { NextRequest } from 'next/server';
import { fail, ok } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import { listNidhiShareLifecycle } from '@/lib/nidhi/membership/shareLifecycle';

export async function GET(request: NextRequest) {
  if (!getNidhiEdition()) return fail('NIDHI_ROUTE_DISABLED', 404);
  const auth = await requireMobileContext(request);
  if (auth.response) return auth.response;
  if (!auth.context.branchId) return fail('NIDHI_SCOPE_DENIED', 403);
  try {
    const data = await listNidhiShareLifecycle({ ...auth.context, branchId: auth.context.branchId });
    return ok([...data.certificates, ...data.transfers, ...data.dividends]);
  } catch (error) {
    if (error instanceof Error && error.message === 'NIDHI_POLICY_AUTHORITY_DENIED') {
      return fail(error.message, 403);
    }
    return fail('NIDHI_SHARE_LIFECYCLE_READ_FAILED', 500);
  }
}
