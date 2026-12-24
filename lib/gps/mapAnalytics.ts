/**
 * Pure server-side GPS analytics & route-map aggregation helpers (STABLE-8).
 * Computes trail distance, speeds, active/idle durations, stationary stops,
 * and route-wise collection progress without client-side arithmetic drift.
 */

export interface RawPingPoint {
  lat: number;
  lng: number;
  capturedAt: Date;
  speedMps?: number | null;
  accuracyM?: number | null;
  isMocked?: boolean;
  pingType?: string | null;
}

export interface DetectedStop {
  lat: number;
  lng: number;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  pingCount: number;
}

export interface TrailAnalytics {
  totalDistanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  activeMinutes: number;
  idleMinutes: number;
  mockedCount: number;
  pingCount: number;
  firstPingAt: string | null;
  lastPingAt: string | null;
  stops: DetectedStop[];
}

export const ROUTE_MAP_PALETTE = [
  '#7c3aed',
  '#2563eb',
  '#059669',
  '#d97706',
  '#dc2626',
  '#0891b2',
  '#c026d3',
  '#4f46e5',
  '#ea580c',
  '#0d9488',
] as const;

export function routeColorForIndex(index: number): string {
  return ROUTE_MAP_PALETTE[Math.abs(index) % ROUTE_MAP_PALETTE.length];
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function markTrailGaps<T extends { capturedAt: Date }>(points: T[], maxGapMs: number) {
  return points.map((point, i) => ({
    ...point,
    breakBefore: i > 0 && maxGapMs > 0 &&
      point.capturedAt.getTime() - points[i - 1].capturedAt.getTime() > maxGapMs,
  }));
}

export function computeTrailAnalytics(
  rawPings: RawPingPoint[],
  opts?: { stopRadiusMeters?: number; minStopMinutes?: number; maxGapMs?: number },
): TrailAnalytics {
  const stopRadius = opts?.stopRadiusMeters ?? 80;
  const minStopMinutes = opts?.minStopMinutes ?? 5;

  const pings = markTrailGaps([...rawPings]
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime()), opts?.maxGapMs ?? 0);

  if (pings.length === 0) {
    return {
      totalDistanceKm: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      activeMinutes: 0,
      idleMinutes: 0,
      mockedCount: 0,
      pingCount: 0,
      firstPingAt: null,
      lastPingAt: null,
      stops: [],
    };
  }

  let missingMs = 0;
  let totalMeters = 0;
  let maxSpeedKmh = 0;
  let mockedCount = 0;

  for (let i = 0; i < pings.length; i++) {
    const curr = pings[i];
    if (curr.isMocked) mockedCount += 1;
    if (curr.speedMps != null && Number.isFinite(curr.speedMps) && curr.speedMps > 0) {
      const kmh = curr.speedMps * 3.6;
      if (kmh <= 180 && kmh > maxSpeedKmh) maxSpeedKmh = kmh;
    }
    if (i > 0) {
      const prev = pings[i - 1];
      if (curr.breakBefore) {
        missingMs += curr.capturedAt.getTime() - prev.capturedAt.getTime();
        continue;
      }
      if (!curr.isMocked && !prev.isMocked) {
        const dtSec = Math.max(0, (curr.capturedAt.getTime() - prev.capturedAt.getTime()) / 1000);
        const dist = haversineMeters(prev.lat, prev.lng, curr.lat, curr.lng);
        // Ignore GPS jitter (<10m) and unrealistic jumps (>180 km/h)
        const impliedKmh = dtSec > 0 ? (dist / dtSec) * 3.6 : 0;
        if (dist >= 10 && (dtSec === 0 || impliedKmh <= 180)) {
          totalMeters += dist;
          if (dtSec >= 10 && impliedKmh > maxSpeedKmh) maxSpeedKmh = impliedKmh;
        }
      }
    }
  }

  // Stationary / idle stop clustering
  const stops: DetectedStop[] = [];
  let clusterStart = 0;
  for (let i = 1; i <= pings.length; i++) {
    const endOfList = i === pings.length;
    const anchor = pings[clusterStart];
    const farFromAnchor =
      endOfList || pings[i].breakBefore || haversineMeters(anchor.lat, anchor.lng, pings[i].lat, pings[i].lng) > stopRadius;
    if (farFromAnchor) {
      const cluster = pings.slice(clusterStart, i);
      const durationMs =
        cluster[cluster.length - 1].capturedAt.getTime() - cluster[0].capturedAt.getTime();
      const durationMinutes = Math.round(durationMs / 60_000);
      if (cluster.length >= 2 && durationMinutes >= minStopMinutes) {
        const avgLat = cluster.reduce((s, p) => s + p.lat, 0) / cluster.length;
        const avgLng = cluster.reduce((s, p) => s + p.lng, 0) / cluster.length;
        stops.push({
          lat: avgLat,
          lng: avgLng,
          startAt: cluster[0].capturedAt.toISOString(),
          endAt: cluster[cluster.length - 1].capturedAt.toISOString(),
          durationMinutes,
          pingCount: cluster.length,
        });
      }
      clusterStart = i;
    }
  }

  const totalSpanMinutes = Math.max(
    0,
    Math.round(
      (pings[pings.length - 1].capturedAt.getTime() - pings[0].capturedAt.getTime() - missingMs) / 60_000,
    ),
  );
  const idleMinutes = stops.reduce((s, st) => s + st.durationMinutes, 0);
  const activeMinutes = Math.max(0, totalSpanMinutes - idleMinutes);
  const totalDistanceKm = Math.round((totalMeters / 1000) * 100) / 100;
  const movingHours = Math.max(activeMinutes, 1) / 60;
  const avgSpeedKmh =
    totalDistanceKm > 0
      ? Math.min(180, Math.round((totalDistanceKm / movingHours) * 10) / 10)
      : 0;

  return {
    totalDistanceKm,
    avgSpeedKmh,
    maxSpeedKmh: Math.round(maxSpeedKmh * 10) / 10,
    activeMinutes,
    idleMinutes,
    mockedCount,
    pingCount: pings.length,
    firstPingAt: pings[0].capturedAt.toISOString(),
    lastPingAt: pings[pings.length - 1].capturedAt.toISOString(),
    stops,
  };
}
