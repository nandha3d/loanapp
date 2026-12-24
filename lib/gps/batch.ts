import { createHash } from 'node:crypto';

export function prepareBatch(points: unknown[], owner: string, onDuty: (at: Date) => boolean, now: Date) {
  const rejected: number[] = [];
  const rows = points.flatMap((point, index) => {
    const p = point as Record<string, unknown> | null;
    const capturedAt = p?.capturedAt === undefined ? now :
      new Date(typeof p.capturedAt === 'string' ? p.capturedAt : NaN);
    if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number' ||
        !Number.isFinite(p.lat) || !Number.isFinite(p.lng) ||
        Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180 || capturedAt > now || !onDuty(capturedAt)) {
      rejected.push(index);
      return [];
    }
    // Use the existing primary key. Identical captures survive a lost HTTP response exactly once.
    const id = createHash('sha256').update(JSON.stringify([owner, capturedAt, p.lat, p.lng])).digest('hex');
    return [{
      id, capturedAt, lat: p.lat, lng: p.lng,
      routeId: typeof p.routeId === 'string' ? p.routeId : null,
      accuracyM: typeof p.accuracyM === 'number' ? p.accuracyM : null,
      speedMps: typeof p.speedMps === 'number' ? p.speedMps : null,
      isMocked: p.isMocked === true, isOnDuty: true,
    }];
  });
  return { rows, rejected };
}
