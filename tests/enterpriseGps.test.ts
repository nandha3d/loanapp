import assert from 'node:assert/strict';
import { dutyWindow, trackingLease } from '../lib/gps/duty';
import { prepareBatch } from '../lib/gps/batch';

const night = dutyWindow('22:00', '05:59', 'Asia/Kolkata');
const at = (time: string) => new Date('2026-01-02T' + time + '+05:30');
for (const [time, expected] of [
  ['21:59:59', false], ['22:00:00', true], ['00:00:00', true],
  ['05:59:59', true], ['06:00:00', false],
] as const) assert.equal(night(at(time)), expected);
assert.equal(trackingLease(at('05:59:55'), night), 5000);
assert.equal(trackingLease(at('06:00:00'), night), 0);
assert.equal(dutyWindow('09:00', '18:00', 'Asia/Kolkata')(at('17:20:00')), true);
assert.equal(dutyWindow('09:00', '18:00', 'Invalid')(at('17:20:00')), false);
assert.equal(dutyWindow('00:00', '25:00', 'UTC')(at('17:20:00')), false);
const point = { lat: 10, lng: 15, capturedAt: at('00:10:00').toISOString() };
const batch = [point, null, { ...point, lat: 92 }, { ...point, capturedAt: 'bad' },
  { ...point, capturedAt: at('10:10:00').toISOString(), isOnDuty: true },
  { ...point, capturedAt: at('23:00:00').toISOString() }];
const first = prepareBatch(batch, 'owner-a', night, at('22:30:00'));
assert.deepEqual(first.rejected, [1, 2, 3, 4, 5]);
assert.equal(first.rows.length, 1);
assert.equal(first.rows[0].id, prepareBatch([point], 'owner-a', night, at('22:31:00')).rows[0].id);
assert.notEqual(first.rows[0].id, prepareBatch([point], 'owner-b', night, at('22:31:00')).rows[0].id);
console.log('GPS duty, partial acknowledgement and retry identity passed');

import { computeTrailAnalytics, markTrailGaps } from '../lib/gps/mapAnalytics';
const trail = [
  { lat: 10, lng: 15, capturedAt: at('00:10:00') },
  { lat: 10, lng: 15, capturedAt: at('00:15:00') },
  { lat: 10, lng: 16, capturedAt: at('04:15:00') },
];
assert.deepEqual(markTrailGaps(trail, 300000).map(p => p.breakBefore), [false, false, true]);
const stats = computeTrailAnalytics(trail, { maxGapMs: 300000 });
assert.equal(stats.totalDistanceKm, 0);
assert.equal(stats.idleMinutes, 5);
assert.equal(stats.activeMinutes, 0);
