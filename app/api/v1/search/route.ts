import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { checkRateLimit, routeKey } from '@/lib/rateLimit';
import { runOmniSearch, type OmniSearchType } from '@/lib/search/omniSearch';

const VALID_TYPES = new Set<OmniSearchType>(['customer', 'loan', 'vehicle']);

/**
 * GET /api/v1/search?q=&types=&limit=
 * Universal scoped omni-search across authorized schemes (ILP-REQ-018).
 * Blocks raw 12-digit Aadhaar lookups (HTTP 400) without echoing input.
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);

  const rl = await checkRateLimit(routeKey('search', `${ctx.tenantId}:${ctx.userId}`), {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) return fail('Too many search requests. Please wait a moment.', 429);

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || '';
  const limit = Number.parseInt(searchParams.get('limit') || '8', 10) || 8;
  const rawTypes = (searchParams.get('types') || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is OmniSearchType => VALID_TYPES.has(s as OmniSearchType));

  try {
    const result = await runOmniSearch(ctx, q, {
      types: rawTypes.length ? rawTypes : undefined,
      limit,
    });
    if (result.blockedReason === 'aadhaar_not_allowed') {
      return fail('Plaintext Aadhaar search is prohibited for privacy compliance.', 400);
    }
    return ok(result);
  } catch (e: any) {
    console.error('[/api/v1/search GET]', e?.message);
    return fail('Search failed', 500);
  }
}
