import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { startOfBusinessToday } from '@/lib/businessTime';
import { computeCalibratedRecoveryForecast } from '@/lib/analytics/recoveryForecast';

/**
 * GET /api/v1/analytics/forecast
 * Calibrated Week 1–4 probability-weighted 30-day recovery forecaster +
 * High/Medium/Low repayment probability radar (ILP-REQ-025).
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const today = startOfBusinessToday();
    const past90 = new Date(today.getTime() - 90 * 86_400_000);
    const future30 = new Date(today.getTime() + 30 * 86_400_000);
    const branchWhere = scopedBranchWhere(ctx);

    const [historyRows, futureRows, loanGroups] = await Promise.all([
      prisma.instalment.findMany({
        where: {
          dueDate: { gte: past90, lt: today },
          loan: { is: { tenantId: ctx.tenantId, appType: ctx.appType, ...branchWhere } },
        },
        select: { status: true, dueDate: true, receivedAt: true },
        take: 2000,
      }),
      prisma.instalment.findMany({
        where: {
          dueDate: { gte: today, lt: future30 },
          status: { in: ['upcoming', 'partial'] },
          loan: { is: { tenantId: ctx.tenantId, appType: ctx.appType, status: { in: ['active', 'overdue'] }, ...branchWhere } },
        },
        select: { dueDate: true, dueAmount: true, receivedAmount: true },
      }),
      prisma.loan.findMany({
        where: { tenantId: ctx.tenantId, appType: ctx.appType, status: { in: ['active', 'overdue'] }, ...branchWhere },
        select: {
          id: true,
          instalments: {
            where: { dueDate: { lt: today } },
            select: { status: true },
          },
        },
        take: 1500,
      }),
    ]);

    const history = historyRows.map((r) => ({
      paid: r.status === 'paid',
      onTime: r.status === 'paid' && r.receivedAt != null && r.receivedAt <= r.dueDate,
    }));

    const scheduledBuckets = futureRows.map((r) => {
      const daysAhead = Math.max(0, Math.floor((r.dueDate.getTime() - today.getTime()) / 86_400_000));
      const weekIndex = (Math.min(3, Math.floor(daysAhead / 7)) + 1) as 1 | 2 | 3 | 4;
      return {
        weekIndex,
        scheduledDue: Math.max(0, Number(r.dueAmount) - Number(r.receivedAmount || 0)),
      };
    });

    const borrowers = loanGroups.map((l) => {
      const total = l.instalments.length;
      const paid = l.instalments.filter((i) => i.status === 'paid').length;
      return {
        borrowerCount: 1,
        punctualityRatio: total > 0 ? paid / total : 1,
      };
    });

    const forecast = computeCalibratedRecoveryForecast({
      history,
      scheduledBuckets,
      borrowers,
    });

    return ok({
      generatedAt: new Date().toISOString(),
      scope: { appType: ctx.appType, branchId: ctx.branchId },
      ...forecast,
    });
  } catch (e: any) {
    console.error('[/api/v1/analytics/forecast GET]', e?.message);
    return fail('Failed to compute recovery forecast', 500);
  }
}
