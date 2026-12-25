import { markTrailGaps } from '@/lib/gps/mapAnalytics';
import { trailGapMs } from '@/lib/gps/policy';
import { loadDutyWindow } from '@/lib/gps/policy';
import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { gpsAgentWhere, gpsEntryWhere, routeAlerts } from '@/lib/gps/routeProgress';
import {
  DEFAULT_GPS_THRESHOLD_METRES,
  isGpsTrackingEnabled,
} from '@/lib/gps/locationVerifier';
import {
  computeTrailAnalytics,
  haversineMeters,
  routeColorForIndex,
} from '@/lib/gps/mapAnalytics';
import {
  startOfBusinessToday,
  startOfBusinessTomorrow,
} from '@/lib/businessTime';
import { getSetting } from '@/lib/tenant';

/**
 * GET /api/v1/gps/route-map
 * Unified ultra live-map payload for BOTH web and mobile (dualAuth).
 * Query params:
 *   from, to (ISO date/time; default today business day)
 *   routeId, agentId
 *   locationStatus (all | verified | mismatch | mock_location | not_captured)
 *   paymentMode (all | cash | upi | bank | online)
 *   status (all | online | offline | alerts)
 *   q (optional search filter on agent, customer, or route name)
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) {
    return fail('Forbidden', 403);
  }
  if (!(await isGpsTrackingEnabled(ctx.tenantId))) {
    return fail('GPS tracking not enabled', 403);
  }

  try {
    const maxGapMs = await trailGapMs(ctx.tenantId);
    const onDuty = await loadDutyWindow(ctx.tenantId);
    const { searchParams } = new URL(req.url);
    const todayStart = startOfBusinessToday();
    const todayEnd = startOfBusinessTomorrow();

    const fromRaw = searchParams.get('from');
    const toRaw = searchParams.get('to');
    const parsedFrom = fromRaw ? new Date(fromRaw) : todayStart;
    const parsedTo = toRaw ? new Date(toRaw) : todayEnd;
    const from = Number.isNaN(parsedFrom.getTime()) ? todayStart : parsedFrom;
    const to = Number.isNaN(parsedTo.getTime()) ? todayEnd : parsedTo;

    const filterRouteId = searchParams.get('routeId') || '';
    const filterAgentId = searchParams.get('agentId') || '';
    const filterLocStatus = (searchParams.get('locationStatus') || 'all').toLowerCase();
    const filterPayMode = (searchParams.get('paymentMode') || 'all').toLowerCase();
    const filterStatus = (searchParams.get('status') || 'all').toLowerCase();
    const filterFrequency = (searchParams.get('frequency') || 'all').toLowerCase();
    const filterPaymentStatus = (searchParams.get('paymentStatus') || 'all').toLowerCase();
    const searchQ = (searchParams.get('q') || '').trim().toLowerCase();

    const thresholdSetting = await getSetting(
      ctx.tenantId,
      'gps_mismatch_threshold_meters',
      String(DEFAULT_GPS_THRESHOLD_METRES),
    );
    const geofenceRadiusM = Math.max(
      50,
      Math.min(5000, Number.parseInt(thresholdSetting, 10) || DEFAULT_GPS_THRESHOLD_METRES),
    );

    const routeWhere: Prisma.RouteWhereInput = {
      tenantId: ctx.tenantId,
      appType: ctx.appType,
      status: 'active',
      ...scopedBranchWhere(ctx),
    };

    const [routes, allAgents] = await Promise.all([
      prisma.route.findMany({
        where: routeWhere,
        select: {
          id: true,
          name: true,
          routeAgents: {
            select: {
              agentId: true,
              agent: { select: { id: true, name: true, phone: true } },
            },
          },
          _count: { select: { customers: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.user.findMany({
        where: {
          ...gpsAgentWhere(ctx),
          ...(filterAgentId ? { id: filterAgentId } : {}),
        },
        select: { id: true, name: true, phone: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const routeColorMap = new Map<string, string>();
    const routeNameMap = new Map<string, string>();
    routes.forEach((r, idx) => {
      routeColorMap.set(r.id, routeColorForIndex(idx));
      routeNameMap.set(r.id, r.name);
    });

    const filteredAgentIds = allAgents
      .filter((a) => {
        if (!filterRouteId) return true;
        const route = routes.find((r) => r.id === filterRouteId);
        return route?.routeAgents.some((ra) => ra.agentId === a.id) ?? false;
      })
      .map((a) => a.id);

    const [pings, entries, activeCustomers] = await Promise.all([
      filteredAgentIds.length > 0
        ? prisma.agentLocationPing.findMany({
            where: {
              tenantId: ctx.tenantId,
              agentId: { in: filteredAgentIds },
              isOnDuty: true, branchId: ctx.branchId ?? undefined,
              capturedAt: { gte: from, lt: to },
            },
            orderBy: { capturedAt: 'asc' },
            take: 10_000,
          })
        : Promise.resolve([]),
      prisma.collectionEntry.findMany({
        where: {
          ...gpsEntryWhere(ctx),
          submittedAt: { gte: from, lt: to },
          ...(filterAgentId ? { agentId: filterAgentId } : {}),
          ...(filterRouteId ? { customer: { routeId: filterRouteId } } : {}),
          ...(filterLocStatus !== 'all' ? { locationStatus: filterLocStatus } : {}),
          ...(filterPayMode !== 'all' ? { paymentMode: filterPayMode } : {}),
        },
        select: {
          id: true,
          agentId: true,
          customerId: true,
          dueAmount: true,
          receivedAmount: true,
          paymentMode: true,
          submittedAt: true, gpsCapturedAt: true,
          lat: true,
          lng: true,
          locationStatus: true,
          agent: { select: { name: true } },
          customer: {
            select: {
              name: true,
              customerCode: true,
              profilePhoto: true,
              lat: true,
              lng: true,
              routeId: true,
              route: { select: { id: true, name: true } },
            },
          },
          loan: { select: { loanCode: true, frequency: true, status: true } },
        },
        orderBy: { submittedAt: 'desc' },
        take: 2000,
      }),
      prisma.customer.findMany({
        where: {
          tenantId: ctx.tenantId,
          appType: ctx.appType,
          status: 'active',
          ...scopedBranchWhere(ctx),
          ...(filterRouteId ? { routeId: filterRouteId } : {}),
          loans: { some: { status: { in: ['active', 'overdue'] } } },
        },
        select: {
          id: true,
          name: true,
          customerCode: true,
          phone: true,
          profilePhoto: true,
          lat: true,
          lng: true,
          routeId: true,
          agentId: true,
          route: { select: { name: true } },
          loans: {
            where: { status: { in: ['active', 'overdue'] } },
            select: {
              id: true,
              loanCode: true,
              frequency: true,
              status: true,
              instalments: {
                where: {
                  dueDate: { lt: to },
                  status: { in: ['upcoming', 'missed', 'partial'] },
                },
                select: {
                  dueDate: true,
                  dueAmount: true,
                  receivedAmount: true,
                },
              },
            },
          },
        },
        take: 1000,
      }),
    ]);

    const pingsByAgent = new Map<string, typeof pings>();
    for (const p of pings) {
      const list = pingsByAgent.get(p.agentId) ?? [];
      list.push(p);
      pingsByAgent.set(p.agentId, list);
    }

    const ONLINE_MS = 5 * 60 * 1000;
    const nowMs = Date.now();

    const filteredEntries = entries.filter((e) => {
      if (!searchQ) return true;
      return (
        (e.customer?.name || '').toLowerCase().includes(searchQ) ||
        (e.customer?.customerCode || '').toLowerCase().includes(searchQ) ||
        (e.agent?.name || '').toLowerCase().includes(searchQ) ||
        (e.customer?.route?.name || '').toLowerCase().includes(searchQ) ||
        (e.loan?.loanCode || '').toLowerCase().includes(searchQ)
      );
    });

    // Compute per-customer paid/unpaid/overdue/frequency rollups on the server (STABLE-8).
    const paidByCustomer = new Map<string, number>();
    const paidCountByCustomer = new Map<string, number>();
    for (const e of filteredEntries) {
      paidByCustomer.set(
        e.customerId,
        (paidByCustomer.get(e.customerId) ?? 0) + Number(e.receivedAmount),
      );
      paidCountByCustomer.set(
        e.customerId,
        (paidCountByCustomer.get(e.customerId) ?? 0) + 1,
      );
    }

    const baseCustomerRows = activeCustomers
      .filter((c) => {
        if (filterAgentId && c.agentId && c.agentId !== filterAgentId) return false;
        if (searchQ) {
          return (
            c.name.toLowerCase().includes(searchQ) ||
            (c.customerCode || '').toLowerCase().includes(searchQ) ||
            (c.route?.name || '').toLowerCase().includes(searchQ) ||
            c.loans.some((l) => l.loanCode.toLowerCase().includes(searchQ))
          );
        }
        return true;
      })
      .map((c) => {
        const frequencies = Array.from(
          new Set(c.loans.map((l) => (l.frequency || '').toLowerCase()).filter(Boolean)),
        );
        let dueTodayAmount = 0;
        let overdueAmount = 0;
        let hasOverdueLoan = false;
        for (const l of c.loans) {
          if (l.status === 'overdue') hasOverdueLoan = true;
          for (const inst of l.instalments) {
            const rem = Math.max(0, Number(inst.dueAmount) - Number(inst.receivedAmount || 0));
            if (rem <= 0) continue;
            if (inst.dueDate < from) {
              overdueAmount += rem;
            } else {
              dueTodayAmount += rem;
            }
          }
        }
        const paidAmount = paidByCustomer.get(c.id) ?? 0;
        const isPaid = paidAmount > 0;
        const hasOverdue = hasOverdueLoan || overdueAmount > 0;
        const pendingAmount = Math.round((dueTodayAmount + overdueAmount) * 100) / 100;
        return {
          id: c.id,
          name: c.name,
          customerCode: c.customerCode,
          phone: c.phone,
          profilePhoto: c.profilePhoto,
          lat: c.lat,
          lng: c.lng,
          hasGps: c.lat != null && c.lng != null,
          routeId: c.routeId,
          routeName: c.route?.name ?? null,
          routeColor: c.routeId ? routeColorMap.get(c.routeId) ?? '#7c3aed' : '#64748b',
          agentId: c.agentId,
          frequencies,
          loanCodes: c.loans.map((l) => l.loanCode),
          isPaid,
          hasOverdue,
          paidAmount: Math.round(paidAmount * 100) / 100,
          paidCount: paidCountByCustomer.get(c.id) ?? 0,
          dueTodayAmount: Math.round(dueTodayAmount * 100) / 100,
          overdueAmount: Math.round(overdueAmount * 100) / 100,
          pendingAmount,
        };
      });

    // Frequency chip counts calculated over route/agent/date scope (before cadence/payment pills).
    const frequencyCounts = {
      all: baseCustomerRows.length,
      overdue: baseCustomerRows.filter((c) => c.hasOverdue).length,
      daily: baseCustomerRows.filter((c) => c.frequencies.includes('daily')).length,
      weekly: baseCustomerRows.filter((c) => c.frequencies.includes('weekly')).length,
      biweekly: baseCustomerRows.filter((c) => c.frequencies.includes('biweekly')).length,
      monthly: baseCustomerRows.filter((c) => c.frequencies.includes('monthly')).length,
    };

    const customerById = new Map(baseCustomerRows.map((c) => [c.id, c]));

    const matchesFrequency = (freqs: string[]) =>
      filterFrequency === 'all' || freqs.includes(filterFrequency);

    // Scoped customer universe after frequency filter (used for Paid/Unpaid KPI progress).
    const freqScopedCustomers = baseCustomerRows.filter((c) => matchesFrequency(c.frequencies));
    const totalCustomersCount = freqScopedCustomers.length;
    const totalCustomersCollected = freqScopedCustomers.filter((c) => c.isPaid).length;
    const totalCustomersPending = freqScopedCustomers.filter((c) => !c.isPaid).length;
    const totalCustomersOverdue = freqScopedCustomers.filter((c) => c.hasOverdue).length;
    const collectionProgressPct =
      totalCustomersCount > 0
        ? Math.round((totalCustomersCollected / totalCustomersCount) * 100)
        : 0;
    const totalPendingAmount =
      Math.round(
        freqScopedCustomers
          .filter((c) => !c.isPaid)
          .reduce((s, c) => s + c.pendingAmount, 0) * 100,
      ) / 100;
    const totalOverdueAmount =
      Math.round(
        freqScopedCustomers.reduce((s, c) => s + c.overdueAmount, 0) * 100,
      ) / 100;

    // Customer list filtered by BOTH frequency and paymentStatus (all | paid | unpaid | overdue).
    const customers = freqScopedCustomers.filter((c) => {
      if (filterPaymentStatus === 'paid') return c.isPaid;
      if (filterPaymentStatus === 'unpaid') return !c.isPaid;
      if (filterPaymentStatus === 'overdue') return c.hasOverdue;
      return true;
    });

    const collections = filteredEntries
      .filter((e) => {
        if (filterPaymentStatus === 'unpaid') return false;
        const meta = customerById.get(e.customerId);
        const loanFreq = (e.loan?.frequency || '').toLowerCase();
        if (filterFrequency !== 'all') {
          if (loanFreq !== filterFrequency && !(meta?.frequencies.includes(filterFrequency))) {
            return false;
          }
        }
        if (filterPaymentStatus === 'overdue' && !(meta?.hasOverdue || e.loan?.status === 'overdue')) {
          return false;
        }
        return true;
      })
      .map((e) => {
        const custLat = e.customer?.lat ?? null;
        const custLng = e.customer?.lng ?? null;
        const meta = customerById.get(e.customerId);
        const distanceMeters =
          onDuty(e.gpsCapturedAt ?? e.submittedAt) && e.lat != null && e.lng != null && custLat != null && custLng != null
            ? Math.round(haversineMeters(e.lat, e.lng, custLat, custLng))
            : null;
        const rId = e.customer?.routeId ?? null;
        return {
          id: e.id,
          agentId: e.agentId,
          agentName: e.agent?.name ?? '—',
          customerId: e.customerId,
          customerName: e.customer?.name ?? '—',
          customerCode: e.customer?.customerCode ?? '',
          customerPhoto: e.customer?.profilePhoto ?? null,
          loanCode: e.loan?.loanCode ?? '',
          frequency: (e.loan?.frequency || '').toLowerCase(),
          hasOverdue: Boolean(meta?.hasOverdue || e.loan?.status === 'overdue'),
          routeId: rId,
          routeName: e.customer?.route?.name ?? null,
          routeColor: rId ? routeColorMap.get(rId) ?? '#7c3aed' : '#64748b',
          dueAmount: Number(e.dueAmount),
          receivedAmount: Number(e.receivedAmount),
          paymentMode: e.paymentMode,
          submittedAt: e.submittedAt.toISOString(),
          lat: onDuty(e.gpsCapturedAt ?? e.submittedAt) ? e.lat : null,
          lng: onDuty(e.gpsCapturedAt ?? e.submittedAt) ? e.lng : null,
          customerLat: custLat,
          customerLng: custLng,
          distanceMeters,
          locationStatus: e.locationStatus || 'not_captured',
          isPaid: true,
        };
      });

    const pendingCustomers = customers
      .filter((c) => !c.isPaid && c.lat != null && c.lng != null)
      .map((c) => ({
        id: c.id,
        name: c.name,
        customerCode: c.customerCode,
        phone: c.phone,
        profilePhoto: c.profilePhoto,
        lat: c.lat!,
        lng: c.lng!,
        routeId: c.routeId,
        routeName: c.routeName,
        routeColor: c.routeColor,
        agentId: c.agentId,
        frequencies: c.frequencies,
        loanCodes: c.loanCodes,
        hasOverdue: c.hasOverdue,
        dueTodayAmount: c.dueTodayAmount,
        overdueAmount: c.overdueAmount,
        pendingAmount: c.pendingAmount,
        isPaid: false,
      }));

    // Build agent telemetry + trails + stops
    const agentRows = allAgents
      .filter((a) => filteredAgentIds.includes(a.id))
      .map((agent) => {
        const agentPings = pingsByAgent.get(agent.id) ?? [];
        const stats = computeTrailAnalytics(agentPings, { maxGapMs });
        const lastPing = agentPings[agentPings.length - 1] ?? null;
        const online =
          lastPing != null && nowMs - lastPing.capturedAt.getTime() <= ONLINE_MS;
        const agentColls = collections.filter((c) => c.agentId === agent.id);
        const mismatches = agentColls.filter((c) => c.locationStatus === 'mismatch').length;
        const alerts = routeAlerts({
          lastPingAt: lastPing?.capturedAt ?? null,
          mismatchCount: mismatches,
        });
        if (stats.mockedCount > 0) alerts.push('mock_gps_detected');
        const assignedRoutes = routes
          .filter((r) => r.routeAgents.some((ra) => ra.agentId === agent.id))
          .map((r) => ({ id: r.id, name: r.name, color: routeColorMap.get(r.id) ?? '#7c3aed' }));

        return {
          agentId: agent.id,
          agentName: agent.name,
          agentPhone: agent.phone ?? '',
          lat: lastPing?.lat ?? null,
          lng: lastPing?.lng ?? null,
          capturedAt: lastPing?.capturedAt.toISOString() ?? null,
          online,
          collectedAmount: agentColls.reduce((s, c) => s + c.receivedAmount, 0),
          collectedCount: agentColls.length,
          verifiedCount: agentColls.filter((c) => c.locationStatus === 'verified').length,
          mismatchCount: mismatches,
          alerts,
          routes: assignedRoutes,
          stats,
          path: markTrailGaps(agentPings.slice(-500), maxGapMs).map((p) => ({
            breakBefore: p.breakBefore,
            lat: p.lat,
            lng: p.lng,
            capturedAt: p.capturedAt.toISOString(),
            speedMps: p.speedMps ?? null,
            accuracyM: p.accuracyM ?? null,
            isMocked: Boolean(p.isMocked),
            pingType: p.pingType ?? null,
          })),
        };
      })
      .filter((a) => {
        if (searchQ && !a.agentName.toLowerCase().includes(searchQ)) {
          // Keep agent if they have matching collections
          if (a.collectedCount === 0) return false;
        }
        if (filterStatus === 'online') return a.online;
        if (filterStatus === 'offline') return !a.online;
        if (filterStatus === 'alerts') return a.alerts.length > 0;
        return true;
      });

    // Build route-wise collection map rollups
    const routeRollups = routes
      .filter((r) => !filterRouteId || r.id === filterRouteId)
      .map((r, idx) => {
        const color = routeColorMap.get(r.id) ?? routeColorForIndex(idx);
        const rColls = collections.filter((c) => c.routeId === r.id);
        const rPending = pendingCustomers.filter((c) => c.routeId === r.id);
        const allPts = [
          ...rColls.filter((c) => c.lat != null && c.lng != null).map((c) => ({ lat: c.lat!, lng: c.lng! })),
          ...rPending.map((c) => ({ lat: c.lat, lng: c.lng })),
        ];
        const centerLat = allPts.length ? allPts.reduce((s, p) => s + p.lat, 0) / allPts.length : null;
        const centerLng = allPts.length ? allPts.reduce((s, p) => s + p.lng, 0) / allPts.length : null;
        const totalStops = rColls.length + rPending.length;
        const modeMap: Record<string, number> = {};
        for (const c of rColls) {
          modeMap[c.paymentMode] = (modeMap[c.paymentMode] ?? 0) + c.receivedAmount;
        }
        return {
          routeId: r.id,
          routeName: r.name,
          color,
          agents: r.routeAgents.map((ra) => ({
            agentId: ra.agentId,
            agentName: ra.agent?.name ?? '—',
          })),
          totalCustomers: r._count.customers,
          collectedCount: rColls.length,
          pendingCount: rPending.length,
          collectedAmount: rColls.reduce((s, c) => s + c.receivedAmount, 0),
          verifiedCount: rColls.filter((c) => c.locationStatus === 'verified').length,
          mismatchCount: rColls.filter((c) => c.locationStatus === 'mismatch').length,
          noGpsCount: rColls.filter((c) => c.lat == null || c.lng == null).length,
          completionPct: totalStops > 0 ? Math.round((rColls.length / totalStops) * 100) : 0,
          centerLat,
          centerLng,
          modeBreakdown: modeMap,
        };
      });

    // Flatten stops across filtered agents for map overlay
    const stops = agentRows.flatMap((a) =>
      a.stats.stops.map((st, idx) => ({
        id: `${a.agentId}-stop-${idx}`,
        agentId: a.agentId,
        agentName: a.agentName,
        ...st,
      })),
    );

    const verifiedTotal = collections.filter((c) => c.locationStatus === 'verified').length;
    const mismatchTotal = collections.filter((c) => c.locationStatus === 'mismatch').length;
    const noGpsTotal = collections.filter((c) => c.lat == null || c.lng == null).length;

    return ok({
      generatedAt: new Date().toISOString(),
      geofenceRadiusM,
      range: { from: from.toISOString(), to: to.toISOString() },
      summary: {
        totalAgents: agentRows.length,
        onlineAgents: agentRows.filter((a) => a.online).length,
        alertAgents: agentRows.filter((a) => a.alerts.length > 0).length,
        totalRoutes: routeRollups.length,
        totalCollected: collections.reduce((s, c) => s + c.receivedAmount, 0),
        totalCollectionsCount: collections.length,
        verifiedCount: verifiedTotal,
        mismatchCount: mismatchTotal,
        noGpsCount: noGpsTotal,
        verifiedPct:
          collections.length > 0
            ? Math.round((verifiedTotal / collections.length) * 100)
            : 0,
        totalDistanceKm:
          Math.round(agentRows.reduce((s, a) => s + a.stats.totalDistanceKm, 0) * 100) / 100,
        totalStopsCount: stops.length,
        totalPendingCustomers: totalCustomersPending,
        totalCustomersCount,
        totalCustomersCollected,
        totalCustomersPending,
        totalCustomersOverdue,
        collectionProgressPct,
        totalPendingAmount,
        totalOverdueAmount,
        frequencyCounts,
        mockedPings: agentRows.reduce((s, a) => s + a.stats.mockedCount, 0),
      },
      routes: routeRollups,
      agents: agentRows,
      collections,
      pendingCustomers,
      customers,
      stops,
      availableRoutes: routes.map((r, idx) => ({
        id: r.id,
        name: r.name,
        color: routeColorMap.get(r.id) ?? routeColorForIndex(idx),
      })),
      availableAgents: allAgents.map((a) => ({
        id: a.id,
        name: a.name,
      })),
    });
  } catch (e: any) {
    console.error('[/api/v1/gps/route-map GET]', e?.message);
    return fail('Failed to load live route map data', 500);
  }
}
