import { fail, ok } from '@/lib/api/v1-envelope';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return fail('NIDHI_ROUTE_DISABLED', 404);
  if (result.status === 'denied') return fail('NIDHI_SCOPE_DENIED', 403);
  const response = ok(result.workspace);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
