import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { previewRouteSplit, executeRouteSplit, RouteSplitError } from '@/lib/routes/split';

/**
 * POST /api/v1/routes/split
 * Body: { mode: 'preview' | 'execute', sourceRouteId, targetRouteId?, newTargetRouteName?, assignedAgentId?, customerIds, reason? }
 * Atomic line-splitting & borrower reassignment wizard (ILP-REQ-015, SCOPE-14).
 */
export async function POST(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);

  try {
    const body = await req.json();
    const mode = body?.mode === 'execute' ? 'execute' : 'preview';
    const input = {
      sourceRouteId: String(body?.sourceRouteId || ''),
      targetRouteId: body?.targetRouteId ? String(body.targetRouteId) : null,
      newTargetRouteName: body?.newTargetRouteName ? String(body.newTargetRouteName) : null,
      assignedAgentId: body?.assignedAgentId ? String(body.assignedAgentId) : null,
      customerIds: Array.isArray(body?.customerIds) ? body.customerIds.map(String) : [],
      reason: body?.reason ? String(body.reason).slice(0, 240) : null,
    };

    if (mode === 'preview') {
      const preview = await previewRouteSplit(ctx, input);
      return ok(preview);
    }

    const result = await executeRouteSplit(ctx, input);
    return ok(result);
  } catch (e: any) {
    if (e instanceof RouteSplitError) return fail(e.message, e.status);
    console.error('[/api/v1/routes/split POST]', e?.message);
    return fail('Route split failed', 500);
  }
}
