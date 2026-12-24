import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { getTenantName } from '@/lib/tenant';
import { parseBusinessDayUtc, startOfBusinessToday } from '@/lib/businessTime';
import { buildOwnerDailySummary } from '@/lib/collection/bulkOutcomes';

async function generateSummary(ctx: NonNullable<Awaited<ReturnType<typeof resolveActor>>>, dateParam?: string | null) {
  const dayStart = dateParam ? parseBusinessDayUtc(dateParam) : startOfBusinessToday();
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const dateStr = dayStart.toISOString().slice(0, 10);

  const [tenantName, branchRow, entries, pendingApprovalsCount] = await Promise.all([
    getTenantName(ctx.tenantId),
    ctx.branchId
      ? prisma.branch.findFirst({ where: { id: ctx.branchId, tenantId: ctx.tenantId }, select: { name: true } })
      : Promise.resolve(null),
    prisma.collectionEntry.findMany({
      where: {
        tenantId: ctx.tenantId,
        submittedAt: { gte: dayStart, lt: dayEnd },
        loan: { is: { appType: ctx.appType, ...scopedBranchWhere(ctx) } },
      },
      select: { receivedAmount: true, paymentMode: true },
    }),
    prisma.approvalRequest.count({
      where: {
        tenantId: ctx.tenantId,
        status: 'pending',
        requestedBy: { is: { appType: ctx.appType, ...(ctx.branchId ? { branchId: ctx.branchId } : {}) } },
      },
    }),
  ]);

  return buildOwnerDailySummary({
    date: dateStr,
    tenantName,
    branchName: branchRow?.name || 'All Branches',
    appType: ctx.appType,
    entries: entries.map((e) => ({ mode: e.paymentMode, amount: Number(e.receivedAmount) })),
    pendingApprovalsCount,
  });
}

/**
 * GET /api/v1/collection/owner-summary?date=YYYY-MM-DD
 * Non-PII daily owner collection summary preview (ILP-REQ-014).
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const dateParam = new URL(req.url).searchParams.get('date');
    const summary = await generateSummary(ctx, dateParam);
    return ok(summary);
  } catch (e: any) {
    console.error('[/api/v1/collection/owner-summary GET]', e?.message);
    return fail('Failed to build daily summary', 500);
  }
}

/**
 * POST /api/v1/collection/owner-summary
 * Records an immutable audit snapshot of the owner summary dispatch (ILP-REQ-014-AC03).
 * Never accepts arbitrary external recipient numbers in the request body.
 */
export async function POST(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const body = await req.json().catch(() => ({}));
    if (body?.recipientPhone) {
      return fail('External recipient override is forbidden. Summary dispatches strictly to verified owner.', 403);
    }

    const summary = await generateSummary(ctx, body?.date || null);
    await prisma.auditLog.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        action: 'owner_daily_summary_dispatch',
        entityType: 'collection_summary',
        entityId: `${ctx.appType}:${ctx.branchId || 'all'}:${summary.date}`,
        newValue: JSON.stringify({
          date: summary.date,
          totalCollected: summary.totalCollected,
          receiptCount: summary.receiptCount,
          snapshotHash: summary.snapshotHash,
        }),
      },
    });

    return ok({
      ...summary,
      dispatchedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    console.error('[/api/v1/collection/owner-summary POST]', e?.message);
    return fail('Failed to dispatch owner summary', 500);
  }
}
