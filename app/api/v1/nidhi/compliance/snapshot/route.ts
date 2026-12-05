import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { buildNidhiComplianceSnapshotFromServer } from '@/lib/nidhi/reports';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';

const snapshotSchema = z.object({
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId || !['admin', 'superadmin'].includes(ctx.role)) return fail('Forbidden', 403);

  if (ctx.role !== 'superadmin' || sandboxPolicyReviewerRole(ctx.userId) !== 'checker') return fail('Forbidden', 403);
  const parsed = snapshotSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid compliance snapshot request', 400);

  try {
    const snapshot = await buildNidhiComplianceSnapshotFromServer(
      { tenantId: ctx.tenantId, appType: ctx.appType, branchId: ctx.branchId },
      parsed.data.asOfDate,
    );
    return ok(snapshot);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Compliance snapshot rejected', 422);
  }
}
