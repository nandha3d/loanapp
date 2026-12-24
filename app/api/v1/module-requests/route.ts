import type { NextRequest } from 'next/server';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { fail, ok } from '@/lib/api/v1-envelope';
import { mobileParityFlags } from '@/lib/features';
import { moduleRequestHistory, requestModule } from '@/lib/moduleRequests';
import { isModuleKey } from '@/types/modules';

async function handle(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  try {
    if (ctx.role !== 'superadmin' || !(await mobileParityFlags(ctx.tenantId)).requests) return fail('Forbidden', 403);
    if (req.method === 'POST') {
      const body = await req.json().catch(() => null);
      if (!isModuleKey(body?.appType) || (body.reason != null && typeof body.reason !== 'string')) {
        return fail('Invalid request', 400);
      }
      const result = await requestModule(ctx, body.appType, body.reason?.trim() || null);
      if (!result.success) return fail(result.error, result.error === 'Forbidden' ? 403 : 409);
    }
    return ok(await moduleRequestHistory(ctx));
  } catch {
    return fail('Module request unavailable', 500);
  }
}

export { handle as GET, handle as POST };
