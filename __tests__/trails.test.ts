import { expect, jest, test } from '@jest/globals';

import { classify, tilesFor, trailsFor } from '../src/lib/trails';

test('classify trails by machine width and legality', () => {
  expect(classify({ highway: 'track', tracktype: 'grade1' })).toEqual({ cls: 'all', legal: 'yes' });
  expect(classify({ highway: 'track', tracktype: 'grade4' })).toEqual({ cls: 'atv', legal: 'yes' });
  expect(classify({ highway: 'track', width: '1' })).toEqual({ cls: 'moto', legal: 'yes' });
  expect(classify({ highway: 'path' })).toEqual({ cls: 'moto', legal: 'unknown' });
  expect(classify({ highway: 'path', motorcycle: 'yes' })).toEqual({ cls: 'moto', legal: 'yes' });
  expect(classify({ highway: 'path', width: '1.8', atv: 'designated' })).toEqual({ cls: 'atv', legal: 'yes' });
  expect(classify({ highway: 'track', motor_vehicle: 'no' })).toEqual({ cls: 'closed', legal: 'no' });
  expect(classify({ highway: 'track', access: 'private', motorcycle: 'yes' })).toEqual({ cls: 'atv', legal: 'yes' });
  expect(classify({ highway: 'footway' })).toBeNull();
  expect(classify({ highway: 'residential' })).toBeNull();
});

test('tiles cover the visible area', () => {
  expect(tilesFor([23.30, 42.60], [23.32, 42.62]).length).toBeGreaterThanOrEqual(1);
});

test('downloads trails once per area and falls back to another server', async () => {
  const body = { elements: [
    { type: 'way', id: 1, tags: { highway: 'track', tracktype: 'grade2' }, geometry: [{ lat: 42.6, lon: 23.3 }, { lat: 42.61, lon: 23.31 }] },
    { type: 'way', id: 2, tags: { highway: 'footway' }, geometry: [{ lat: 42.6, lon: 23.3 }, { lat: 42.61, lon: 23.31 }] },
  ] };
  let calls = 0;
  const fetcher = jest.fn(async () => { calls++; return calls === 1 ? ({ ok: false } as Response) : ({ ok: true, json: async () => body } as unknown as Response); });
  const a = await trailsFor([23.301, 42.601], [23.302, 42.602], fetcher as unknown as typeof fetch);
  expect(a.features).toHaveLength(1);
  expect(a.features[0].properties?.cls).toBe('all');
  await trailsFor([23.301, 42.601], [23.302, 42.602], fetcher as unknown as typeof fetch);
  expect(calls).toBe(2); // second time served from cache
});

test('GPX import reads tracks with elevation and time', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { parseGpx } = require('../src/lib/rides');
  const xml = `<?xml version="1.0"?><gpx><trk><name>Rila loop</name><trkseg>
    <trkpt lat="42.1" lon="23.5"><ele>1200</ele><time>2026-06-01T08:00:00Z</time></trkpt>
    <trkpt lat="42.101" lon="23.5"><ele>1210</ele><time>2026-06-01T08:01:00Z</time></trkpt>
    <trkpt lat="42.102" lon="23.5"/></trkseg></trk></gpx>`;
  const r = parseGpx(xml, 'file', 'atv');
  expect(r.name).toBe('Rila loop');
  expect(r.points).toHaveLength(3);
  expect(Math.round(r.stats.metres)).toBe(222);
  expect(Math.round(r.stats.climb)).toBe(10);
  expect(parseGpx('<gpx></gpx>', 'x', 'moto')).toBeNull();
});
