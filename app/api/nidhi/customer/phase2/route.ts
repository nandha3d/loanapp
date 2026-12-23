import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { dispatchPhase2Action, getPhase2SetupOverview } from '@/lib/nidhi/phase2Setup';

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

function mapErrorStatus(code: string): number {
  if (
    code.includes('DENIED') ||
    code.includes('FORBIDDEN') ||
    code.includes('READ_ONLY') ||
    code.includes('SELF_APPROVAL') ||
    code.includes('AUTHORITY')
  ) {
    return 403;
  }
  if (code.includes('NOT_FOUND')) return 404;
  if (code.includes('ALREADY_DECIDED') || code.includes('CONFLICT') || code.includes('DUPLICATE') || code.includes('EXCEEDS')) {
    return 409;
  }
  if (code.includes('ZodError') || code.includes('INVALID') || code.includes('REQUIRED') || code.includes('BLOCKED') || code.includes('UNRECONCILED') || code.includes('OVERLAP')) {
    return 400;
  }
  return 400;
}

export async function GET(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));

  const url = new URL(request.url);
  const branchHeader = request.headers.get('x-branch-id') ?? url.searchParams.get('branch') ?? undefined;
  const ready = await getNidhiCustomerWorkspace(branchHeader);
  if (ready.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (ready.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));
  if (!ready.workspace.capabilities.viewGovernance && !ready.workspace.capabilities.adminCompany) {
    return withNoStore(fail('NIDHI_GOVERNANCE_READ_FORBIDDEN', 403));
  }

  try {
    const asOfDate = url.searchParams.get('asOfDate') ?? undefined;
    const overview = await getPhase2SetupOverview(ready.staff, asOfDate, branchHeader ?? null);
    return withNoStore(ok(overview));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_PHASE2_READ_FAILED';
    return withNoStore(fail(code, mapErrorStatus(code)));
  }
}

export async function POST(request: Request) {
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

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsedAction = z.object({ action: z.string().trim().min(2).max(80) }).safeParse(body);
  if (!body || !parsedAction.success) {
    return withNoStore(fail('NIDHI_PHASE2_ACTION_INVALID', 400));
  }

  try {
    await assertNidhiCustomerMutationAllowed(ready, parsedAction.data.action);
    const out = await dispatchPhase2Action(ready.staff, body);
    return withNoStore(ok(out));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_PHASE2_ACTION_FAILED';
    return withNoStore(fail(code, mapErrorStatus(code)));
  }
}
