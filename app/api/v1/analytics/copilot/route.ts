import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { checkRateLimit, routeKey } from '@/lib/rateLimit';
import { runOpsCopilot } from '@/lib/ai/opsCopilot';

/**
 * POST /api/v1/analytics/copilot
 * Grounded, read-only, zero-PII Operations Copilot (ILP-REQ-024).
 */
export async function POST(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  const rl = await checkRateLimit(routeKey('copilot', `${ctx.tenantId}:${ctx.userId}`), {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) return fail('Too many Copilot requests', 429);

  try {
    const body = await req.json();
    const question = typeof body?.question === 'string' ? body.question.slice(0, 400) : '';
    const response = await runOpsCopilot(ctx, question);
    return ok(response);
  } catch (e: any) {
    console.error('[/api/v1/analytics/copilot POST]', e?.message);
    return fail('Copilot query failed', 500);
  }
}
