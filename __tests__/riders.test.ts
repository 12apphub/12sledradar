// Rider reports and the riding heatmap: privacy cuts, offline queue, and what is sent.
import { beforeEach, expect, jest, test } from '@jest/globals';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  const join = (...a: any[]) => a.map((x) => (typeof x === 'string' ? x : x.uri)).join('/');
  class File { uri: string; constructor(...a: any[]) { this.uri = join(...a); }
    get exists() { return mockFiles.has(this.uri); } write(s: string) { mockFiles.set(this.uri, s); } textSync() { return mockFiles.get(this.uri) ?? ''; } delete() { mockFiles.delete(this.uri); } }
  class Directory { uri: string; constructor(...a: any[]) { this.uri = join(...a); } get exists() { return true; } create() {} list() { return []; } }
  return { File, Directory, Paths: { document: { uri: 'doc' }, cache: { uri: 'cache' } } };
});

import { fetchHeat, fetchReports, flush, heatPoints, sendReport, shareRide } from '../src/lib/riders';
import { dist, type P, type Ride } from '../src/lib/rides';
import { settings } from '../src/lib/settings';

// A 5 km ride north from Sofia at ~30 km/h, one fix per second.
const ride = (kmh = 30, km = 5): P[] => {
  const n = Math.round((km * 1000) / (kmh / 3.6));
  return Array.from({ length: n + 1 }, (_, i) => [23.3, 42.6 + (i * kmh) / 3.6 / 111195, 600, 1e12 + i * 1000, kmh / 3.6] as P);
};
const calls: { url: string; body?: any }[] = [];
let online = true;
beforeEach(() => {
  calls.length = 0; online = true; mockFiles.clear();
  globalThis.fetch = jest.fn(async (url: string, o?: { body?: string }) => {
    calls.push({ url, body: o?.body ? JSON.parse(o.body) : undefined });
    if (!online) throw new Error('offline');
    if (url.includes('/reports?')) return { ok: true, status: 200, json: async () => ({ reports: [] }) };
    if (url.includes('/heat?')) return { ok: true, status: 200, json: async () => ({ cell: 0.001, cells: [[23300, 42600, 3]] }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  }) as unknown as typeof fetch;
});

test('the phone has a random id for limits, never a name', () => {
  expect(settings.get().dev).toMatch(/^[0-9a-f]{32}$/);
  expect(settings.get().shareRides).toBeNull();
});

test('home privacy: nothing within 500 m of the start or end is in the heatmap', () => {
  const pts = ride();
  const h = heatPoints(pts).filter(([a]) => Number.isFinite(a));
  const first = [h[0][0], h[0][1], 0, 0, 0] as P, last = [h[h.length - 1][0], h[h.length - 1][1], 0, 0, 0] as P;
  for (const [x, y] of h) {
    expect(dist(pts[0], [x, y, 0, 0, 0])).toBeGreaterThanOrEqual(500);
    expect(dist(pts[pts.length - 1], [x, y, 0, 0, 0])).toBeGreaterThanOrEqual(500);
  }
  expect(h.length).toBeGreaterThan(80); // thinned to one point per 25–35 m over 4 km
  expect(h.length).toBeLessThan(200);
  expect(heatPoints(ride(30, 1))).toEqual([]); // too short to hide home: nothing
  // 10 minutes of GPS jitter in the driveway, then a ride: the driveway never shows
  const jitter: P[] = Array.from({ length: 600 }, (_, i) => [23.3 + (i % 2) * 0.00005, 42.6, 600, 1e12 - (600 - i) * 1000, 0] as P);
  const hj = heatPoints([...jitter, ...ride()]).filter(([x]) => Number.isFinite(x));
  expect(hj.every(([x, y]) => dist(jitter[0], [x, y, 0, 0, 0]) >= 500)).toBe(true);
});

test('car speed is left out of the heatmap', () => {
  const h = heatPoints(ride(110));
  expect(h.filter(([a]) => Number.isFinite(a)).length).toBe(0);
});

test('rides are shared only after the rider says yes', async () => {
  const r: Ride = { id: 'r1', name: 'x', mode: 'moto', start: 1, points: ride(), stats: {} as Ride['stats'] };
  await shareRide(r);
  expect(calls.length).toBe(0);
  settings.set({ shareRides: true }, false);
  await shareRide(r);
  expect(calls.length).toBe(1);
  expect(calls[0].url).toBe('https://tiles.12apphub.com/api/ride');
  expect(calls[0].body.dev).toBeUndefined(); // rides carry no phone id
  expect(calls[0].body.id).toMatch(/^[a-z0-9]{24}$/); // random, not the start time
  expect(calls[0].body.pts.length).toBeGreaterThan(80);
  settings.set({ shareRides: null }, false);
});

test('switching sharing off drops rides still waiting for signal', async () => {
  settings.set({ shareRides: true }, false);
  online = false;
  await shareRide({ id: 'r2', name: 'x', mode: 'moto', start: 1, points: ride(), stats: {} as Ride['stats'] });
  expect(JSON.parse(mockFiles.get('doc/rider-queue.json') ?? '[]').length).toBe(1);
  settings.set({ shareRides: false }, false);
  online = true;
  calls.length = 0;
  await flush();
  expect(calls.filter((c) => c.url.endsWith('/api/ride')).length).toBe(0);
  expect(JSON.parse(mockFiles.get('doc/rider-queue.json') ?? '[]').length).toBe(0);
  settings.set({ shareRides: null }, false);
});

test('two quick reports while sending: both go out', async () => {
  await Promise.all([sendReport(42.6, 23.3, 'tree', 'atv'), sendReport(42.7, 23.4, 'water', 'atv'), flush()]);
  const sent = calls.filter((c) => c.url.endsWith('/api/report')).map((c) => c.body.kind);
  expect(sent.sort()).toEqual(['tree', 'water']);
  expect(JSON.parse(mockFiles.get('doc/rider-queue.json') ?? '[]').length).toBe(0);
});

test('a report without signal waits and goes out later', async () => {
  online = false;
  await sendReport(42.61, 23.31, 'mud', 'moto');
  expect(JSON.parse(mockFiles.get('doc/rider-queue.json') ?? '[]').length).toBe(1);
  // shows on the map at once, even offline
  const shown = await fetchReports([23, 42, 24, 43]);
  expect(shown.map((r) => r.kind)).toContain('mud');
  online = true;
  await flush();
  expect(JSON.parse(mockFiles.get('doc/rider-queue.json') ?? '[]').length).toBe(0);
  const sent = calls.filter((c) => c.url.endsWith('/api/report') && c.body);
  expect(sent.at(-1)?.body).toMatchObject({ lat: 42.61, lon: 23.31, kind: 'mud', mode: 'moto' });
});

test('heatmap cells become map points in the middle of each cell', async () => {
  const fc = await fetchHeat([23, 42, 24, 43]);
  expect(fc.features.length).toBe(1);
  const c = (fc.features[0].geometry as GeoJSON.Point).coordinates;
  expect(c[0]).toBeCloseTo(23.3005, 4);
  expect(c[1]).toBeCloseTo(42.6005, 4);
  expect(fc.features[0].properties?.n).toBe(3);
});
