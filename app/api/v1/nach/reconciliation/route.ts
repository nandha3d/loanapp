import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { resolveActor } from '@/lib/api/dualAuth';
import { ok, fail, parseCursorPaging } from '@/lib/api/v1-envelope';
import { nachGate } from '@/lib/featureGate';
import { loanAccessWhere } from '@/lib/loanPolicy';

// Operational review only. Never retry a debit or infer settlement from a list action.
export async function GET(req: NextRequest) {
  const actor = await resolveActor(req);
  if (!actor) return fail('Unauthorized', 401);
  if (actor.appType === 'chitfunds' || !['admin', 'superadmin', 'developer'].includes(actor.role)) {
    return fail('Forbidden', 403);
  }
  const denied = await nachGate(actor.tenantId);
  if (denied) return denied;
  const page = parseCursorPaging(req.url);
  const limit = Math.floor(page.limit);
  const rows = await prisma.nachPresentation.findMany({
    where: {
      tenantId: actor.tenantId,
      mandate: { tenantId: actor.tenantId, loan: { ...loanAccessWhere(actor), deletedAt: null } },
      ...(page.cursor ? { id: { lt: page.cursor } } : {}),
      OR: [
        { status: { in: ['pending', 'submitted', 'failed', 'bounced'] } },
        { status: 'success', collectionEntryId: null },
      ],
    },
    orderBy: { id: 'desc' }, take: limit + 1,
    select: { id: true, status: true, amount: true, presentedAt: true, nextRetryAt: true,
      failureCode: true, razorpayPaymentId: true, razorpayOrderId: true, instalmentId: true,
      mandate: { select: { loan: { select: { id: true, loanCode: true } } } } },
  });
  return ok(rows.slice(0, limit), { limit, nextCursor: rows.length > limit ? rows[limit - 1].id : null });
}
