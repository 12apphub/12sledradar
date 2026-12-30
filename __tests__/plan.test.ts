// Drawing a route: snapping to trails, following a trail between taps, length, climb, saving as a route.
import { expect, jest, test } from '@jest/globals';

jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: {} }));

import { climbFrom, heights, lengthOf, pathOf, planToRide, sample, snap, type LL } from '../src/lib/plan';

// A bendy trail: 5 vertices, ~1.1 km between the first and last.
const trail: LL[] = [[23.300, 42.600], [23.302, 42.602], [23.304, 42.601], [23.306, 42.603], [23.308, 42.602]];

test('a tap near a trail snaps onto it; far away it stays where tapped', () => {
  const s = snap([23.3031, 42.6016], [trail]); // middle of the 2nd stretch
  expect(s.line).toBe(trail);
  expect(s.seg).toBe(1);
  const far = snap([23.4, 42.7], [trail]);
  expect(far.line).toBeNull();
  expect(far.at).toEqual([23.4, 42.7]);
});

test('two taps on the same trail follow its bends, not a straight line', () => {
  const a = snap([23.3002, 42.6003], [trail]), b = snap([23.3078, 42.6021], [trail]);
  const path = pathOf([a, b]);
  expect(path.length).toBe(5); // start, 3 inner bends, end
  const straight = lengthOf([a.at, b.at]);
  expect(lengthOf(path)).toBeGreaterThan(straight * 1.1);
  // Backwards along the trail works too
  expect(pathOf([b, a]).length).toBe(5);
  // Taps not on the same trail join straight
  expect(pathOf([a, snap([23.5, 42.5], [trail])]).length).toBe(2);
});

test('sampling keeps the length and caps the number of points', () => {
  const path: LL[] = [[23.3, 42.6], [23.3, 42.7]]; // ~11 km
  const pts = sample(path, 100);
  expect(pts.length).toBeLessThanOrEqual(100);
  expect(pts.length).toBeGreaterThan(90);
  expect(lengthOf(pts)).toBeCloseTo(lengthOf(path), -1);
});

test('climb from heights counts real climbs, not noise', () => {
  expect(climbFrom([100, 104, 99, 103, 100])).toBe(0);
  expect(climbFrom([100, 150, 120, 200])).toBe(130);
  expect(climbFrom([0, 100, 0, 140])).toBe(40); // 0 = unknown, skipped
});

test('heights come from Open-Meteo in groups of 100; without internet they are 0', async () => {
  const urls: string[] = [];
  globalThis.fetch = jest.fn(async (u: string) => { urls.push(u); const n = new URL(u).searchParams.get('latitude')!.split(',').length;
    return { ok: true, json: async () => ({ elevation: Array.from({ length: n }, (_, i) => 500 + i) }) }; }) as unknown as typeof fetch;
  const pts: LL[] = Array.from({ length: 150 }, (_, i) => [23.3, 42.6 + i * 0.001]);
  const h = await heights(pts);
  expect(urls.length).toBe(2);
  expect(urls[0]).toContain('api.open-meteo.com/v1/elevation');
  expect(h.length).toBe(150);
  expect(h[0]).toBe(500);
  globalThis.fetch = jest.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  expect(await heights(pts.slice(0, 3))).toEqual([0, 0, 0]);
});

test('a drawn route saves like a ride that Navigate can follow', () => {
  const path: LL[] = [[23.3, 42.6], [23.3, 42.61], [23.31, 42.61]];
  const pts = sample(path, 50);
  const h = pts.map((_, i) => 600 + i * 5);
  const r = planToRide(path, h, pts, 'Vitosha loop', 'atv', 1000);
  expect(r.planned).toBe(true);
  expect(r.name).toBe('Vitosha loop');
  expect(r.points.length).toBe(pts.length);
  expect(r.stats.metres).toBeCloseTo(lengthOf(path), 0);
  expect(r.stats.climb).toBeGreaterThan(200);
  expect(r.stats.seconds).toBe(0);
  expect(r.points[0][2]).toBe(600);
});
