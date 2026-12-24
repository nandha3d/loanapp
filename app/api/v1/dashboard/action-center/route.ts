import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { startOfBusinessToday, startOfBusinessTomorrow } from '@/lib/businessTime';
import { computePaymentModeShares } from '@/lib/collection/bulkOutcomes';

/**
 * GET /api/v1/dashboard/action-center
 * Live server-computed Today's Operations & Collection Action Center KPIs (ILP-REQ-023).
 * Never returns fake zeros on error — returns HTTP 500 cleanly so UI displays Retry.
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const todayStart = startOfBusinessToday();
    const todayEnd = startOfBusinessTomorrow();
    const branchWhere = scopedBranchWhere(ctx);

    const [
      todayDueAgg,
      todayEntries,
      overdueLoansCount,
      pendingApprovalsCount,
      openRunsCount,
      pendingKycCount,
    ] = await Promise.all([
      prisma.instalment.aggregate({
        where: {
          dueDate: { gte: todayStart, lt: todayEnd },
          loan: { is: { tenantId: ctx.tenantId, appType: ctx.appType, status: { in: ['active', 'overdue'] }, ...branchWhere } },
        },
        _sum: { dueAmount: true },
        _count: { id: true },
      }),
      prisma.collectionEntry.findMany({
        where: {
          tenantId: ctx.tenantId,
          submittedAt: { gte: todayStart, lt: todayEnd },
          loan: { is: { appType: ctx.appType, ...branchWhere } },
        },
        select: { receivedAmount: true, paymentMode: true },
      }),
      prisma.loan.count({
        where: { tenantId: ctx.tenantId, appType: ctx.appType, status: 'overdue', ...branchWhere },
      }),
      prisma.approvalRequest.count({
        where: {
          tenantId: ctx.tenantId,
          status: 'pending',
          requestedBy: { is: { appType: ctx.appType, ...(ctx.branchId ? { branchId: ctx.branchId } : {}) } },
        },
      }),
      prisma.collectionRun.count({
        where: { tenantId: ctx.tenantId, appType: ctx.appType, status: { in: ['open', 'collecting', 'closed'] }, ...branchWhere },
      }),
      prisma.customer.count({
        where: {
          tenantId: ctx.tenantId,
          appType: ctx.appType,
          kycStatus: { in: ['otp_initiated', 'video_under_review', 'video_submitted', 'pending'] },
          ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
        },
      }),
    ]);

    const modeSummary = computePaymentModeShares(
      todayEntries.map((e) => ({ mode: e.paymentMode, amount: Number(e.receivedAmount) })),
    );

    return ok({
      generatedAt: new Date().toISOString(),
      scope: { appType: ctx.appType, branchId: ctx.branchId },
      todayTargetDue: Number(todayDueAgg._sum.dueAmount || 0),
      todayDueCount: todayDueAgg._count.id,
      todayCollected: modeSummary.totalAmount,
      todayReceiptsCount: todayEntries.length,
      modeBreakdown: modeSummary.rows,
      overdueLoansCount,
      pendingApprovalsCount,
      unreconciledRunsCount: openRunsCount,
      pendingKycCount,
    });
  } catch (e: any) {
    console.error('[/api/v1/dashboard/action-center GET]', e?.message);
    return fail('Failed to load Action Center metrics', 500);
  }
}
