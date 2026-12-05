import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import { quoteNidhiCollectionFromServer } from '@/lib/nidhi/collections';

const allocationSchema = z.object({
  targetType: z.enum(['loan', 'rd_installment', 'fd_installment', 'fee']),
  targetId: z.string().min(1),
  amount: z.string().regex(/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/),
  principalAmt: z.string().optional(),
  interestAmt: z.string().optional(),
  penaltyAmt: z.string().optional(),
});

const quoteSchema = z.object({
  customerId: z.string().min(1),
  requestId: z.string().min(1).max(128),
  collectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMode: z.enum(['cash', 'verified_upi', 'cheque', 'bank_transfer']),
  upiReference: z.string().optional(),
  isOfflineQueue: z.boolean().optional(),
  offlineException: z.string().optional(),
  allocations: z.array(allocationSchema).min(1),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId || !['admin', 'superadmin'].includes(ctx.role)) return fail('Forbidden', 403);

  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid collection quote request', 400);

  try {
    const receipt = await quoteNidhiCollectionFromServer(
      {
        tenantId: ctx.tenantId,
        appType: ctx.appType,
        branchId: ctx.branchId,
        userId: ctx.userId,
      },
      parsed.data,
    );
    return ok(receipt);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Collection quote rejected', 422);
  }
}
