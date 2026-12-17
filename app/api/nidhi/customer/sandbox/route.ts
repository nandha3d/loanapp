import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { assertSandboxOnlyFeatureAllowed } from '@/lib/nidhi/execution/router';
import { dispatchSandboxStudioAction, getSandboxStudioOverview } from '@/lib/nidhi/execution/scenarioStudio';

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

function mapErrorStatus(code: string): number {
  if (
    code.includes('BLOCKED_IN_PRODUCTION') ||
    code.includes('DENIED') ||
    code.includes('FORBIDDEN') ||
    code.includes('READ_ONLY') ||
    code.includes('AUTHORITY')
  ) {
    return 403;
  }
  if (code.includes('NOT_FOUND')) return 404;
  return 400;
}

export async function GET(request: Request) {
  try {
    assertSandboxOnlyFeatureAllowed();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SANDBOX_ONLY_BLOCKED_IN_PRODUCTION';
    return withNoStore(fail(code, 403));
  }

  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));

  const url = new URL(request.url);
  const branchHeader = request.headers.get('x-branch-id') ?? url.searchParams.get('branch') ?? undefined;
  const ready = await getNidhiCustomerWorkspace(branchHeader);
  if (ready.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (ready.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  try {
    const overview = await getSandboxStudioOverview(ready.staff, branchHeader ?? undefined);
    return withNoStore(ok(overview));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SANDBOX_READ_FAILED';
    return withNoStore(fail(code, mapErrorStatus(code)));
  }
}

export async function POST(request: Request) {
  try {
    assertSandboxOnlyFeatureAllowed();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SANDBOX_ONLY_BLOCKED_IN_PRODUCTION';
    return withNoStore(fail(code, 403));
  }

  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (
    request.headers.get('origin') !== profile.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return withNoStore(fail('NIDHI_POLICY_ORIGIN_DENIED', 403));
  }

  const branchHeader = request.headers.get('x-branch-id') ?? undefined;
  const ready = await getNidhiCustomerWorkspace(branchHeader);
  if (ready.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (ready.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  try {
    const body = z
      .object({
        action: z.string().trim().min(1).max(64),
        payload: z.record(z.string(), z.unknown()).optional(),
      })
      .strict()
      .parse(await request.json());

    await assertNidhiCustomerMutationAllowed(ready, body.action);

    const data = await dispatchSandboxStudioAction(ready.staff, body);
    const overview = await getSandboxStudioOverview(ready.staff, branchHeader ?? undefined);
    return withNoStore(ok({ data, overview }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SANDBOX_ACTION_FAILED';
    return withNoStore(fail(code, mapErrorStatus(code)));
  }
}
