import { fail, ok } from '@/lib/api/v1-envelope';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import {
  getSetupTourFullState,
  getSetupTourSummary,
  parseTourPatch,
  updateSetupTourState,
} from '@/lib/nidhi/setupTour';
import { resolveTourRoleProfiles, type TourRoleScope } from '@/lib/nidhi/setupTourCatalog';

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

/**
 * GET /api/nidhi/customer/tour?mode=summary|full
 * Returns personal tour UI state plus (in full mode) server-computed Phase 0-5 readiness.
 */
export async function GET(request: Request) {
  const ready = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (ready.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (ready.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode') === 'full' ? 'full' : 'summary';
  const scope: TourRoleScope = url.searchParams.get('scope') === 'all' ? 'all' : 'role';
  const asOf = url.searchParams.get('asOf') ?? undefined;
  const roleProfiles = resolveTourRoleProfiles(
    ready.staff.role,
    ready.workspace.financialAuthority,
    ready.workspace.isReadOnlyViewer,
  );

  try {
    if (mode === 'summary') {
      const data = await getSetupTourSummary(ready.staff, ready.workspace.activeBranch.id, roleProfiles, scope);
      return withNoStore(ok(data));
    }
    const data = await getSetupTourFullState(ready.staff, ready.workspace.activeBranch.id, asOf, roleProfiles, scope);
    return withNoStore(ok(data));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_TOUR_READ_FAILED';
    return withNoStore(fail(code, 500));
  }
}

/**
 * POST /api/nidhi/customer/tour
 * Persists only the caller's own UI tour preferences (per userId + branchId in AppSetting).
 * Intentionally safe in read_only demo mode because it never mutates financial or governance state.
 */
export async function POST(request: Request) {
  const ready = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (ready.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (ready.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const body = await request.json().catch(() => null);
  const patch = parseTourPatch(body);
  if (!patch) return withNoStore(fail('NIDHI_TOUR_INVALID_PAYLOAD', 400));

  const roleProfiles = resolveTourRoleProfiles(
    ready.staff.role,
    ready.workspace.financialAuthority,
    ready.workspace.isReadOnlyViewer,
  );

  try {
    const persisted = await updateSetupTourState(ready.staff, ready.workspace.activeBranch.id, patch, roleProfiles);
    return withNoStore(ok({ persisted }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_TOUR_UPDATE_FAILED';
    return withNoStore(fail(code, 500));
  }
}
