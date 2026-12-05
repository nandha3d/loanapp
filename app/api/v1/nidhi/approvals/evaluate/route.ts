import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { evaluateNidhiApprovalFromServer } from '@/lib/nidhi/approvals';

const evaluateSchema = z.object({
  approvalRequestId: z.string().min(1),
  action: z.enum(['APPROVE', 'REJECT']),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId || !['admin', 'superadmin'].includes(ctx.role)) return fail('Forbidden', 403);

  const parsed = evaluateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid approval evaluation request', 400);

  try {
    const decision = await evaluateNidhiApprovalFromServer(
      {
        tenantId: ctx.tenantId,
        appType: ctx.appType,
        branchId: ctx.branchId,
        userId: ctx.userId,
      },
      parsed.data,
    );
    return ok({ ...decision, executionAllowed: false });
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Approval evaluation rejected', 422);
  }
}
