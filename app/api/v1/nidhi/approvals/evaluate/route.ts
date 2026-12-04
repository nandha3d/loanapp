import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { evaluateApprovalAction } from '@/lib/nidhi/approvals';

const evaluateSchema = z.object({
  request: z.object({
    id: z.string().min(1),
    tenantId: z.string().min(1),
    branchId: z.string().min(1),
    resourceType: z.enum([
      'MEMBERSHIP',
      'SHARE_ALLOTMENT',
      'DEPOSIT_OPENING',
      'LOAN_SANCTION',
      'LIEN_RELEASE',
      'REVERSAL',
      'PAYOUT_EXPORT',
      'BANK_BENEFICIARY',
      'CASH_VARIANCE',
      'BUSINESS_DAY_CLOSE',
      'POLICY_CHANGE',
    ]),
    resourceId: z.string().min(1),
    makerId: z.string().min(1),
    payloadHash: z.string().length(64),
    policyVersionCode: z.string().min(1),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED']),
  }),
  checkerId: z.string().min(1),
  checkerRole: z.string().min(1),
  checkerRoleRevoked: z.boolean().optional(),
  action: z.enum(['APPROVE', 'REJECT']),
  currentPayload: z.record(z.string(), z.unknown()),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId) return fail('Forbidden', 403);

  const parsed = evaluateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid approval evaluation request', 400);

  if (parsed.data.request.tenantId !== ctx.tenantId || parsed.data.request.branchId !== ctx.branchId) {
    return fail('Forbidden', 403);
  }

  try {
    const decision = evaluateApprovalAction(parsed.data);
    return ok({ ...decision, executionAllowed: false });
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Approval evaluation rejected', 422);
  }
}
