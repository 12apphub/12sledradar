import { expect, jest, test } from '@jest/globals';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class File { uri: string; constructor(...p: any[]) { this.uri = p.map((x) => (typeof x === 'string' ? x : x.uri)).join('/'); }
    get exists() { return mockFiles.has(this.uri); } get name() { return this.uri.split('/').pop(); }
    write(s: string) { mockFiles.set(this.uri, s); } textSync() { return mockFiles.get(this.uri) ?? ''; } delete() { mockFiles.delete(this.uri); } }
  class Directory { uri: string; constructor(...p: any[]) { this.uri = p.map((x) => (typeof x === 'string' ? x : x.uri)).join('/'); }
    get exists() { return true; } create() {} list() { return [...mockFiles.keys()].filter((k) => k.startsWith(this.uri + '/')).map((k) => new File(k)); } }
  return { File, Directory, Paths: { document: { uri: 'doc' }, cache: { uri: 'cache' } } };
});

import { classify, decodeTile, deleteAreaTrails, offlineTrails, saveAreaTrails, tilesFor } from '../src/lib/trails';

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

// A real z13 tile from our tile server (two trails near Sofia: an ATV track and a moto path).
const TILE = 'GqEBeAIKBnRyYWlscyiAIBoDY2xzGgVsZWdhbBoCaHcaB3N1cmZhY2UaCXRyYWNrdHlwZSIFCgNhdHYiBQoDeWVzIgYKBGRpcnQiBgoEbW90byIGCgRwYXRoIgcKBXRyYWNrIggKBmdyYWRlMxIZGAISBgADAQECBCINCdQbtg8SrQu1D3WfARIaGAISCgAAAQECBQMCBAYiCgmMDZojCsgO4xM=';
const tileBuf = () => Uint8Array.from(atob(TILE), (c) => c.charCodeAt(0)).buffer;

test('decodes our trail tiles into map lines with machine class', () => {
  const f = decodeTile(tileBuf(), 4626, 3022);
  expect(f).toHaveLength(2);
  expect(f.map((x) => x.properties?.cls).sort()).toEqual(['atv', 'moto']);
  const g = f[0].geometry as GeoJSON.LineString;
  expect(Math.abs(g.coordinates[0][0] - 23.3)).toBeLessThan(0.02);
  expect(Math.abs(g.coordinates[0][1] - 42.6)).toBeLessThan(0.02);
});

test('offline area: downloads trail tiles from our server, keeps them, deletes them', async () => {
  const urls: string[] = [];
  const fetcher = jest.fn(async (u: string) => { urls.push(u); return u.includes('/4626/3022.') ? ({ ok: true, status: 200, arrayBuffer: async () => tileBuf() } as unknown as Response) : ({ ok: true, status: 204 } as Response); });
  const n = await saveAreaTrails('area-1', [23.29, 42.59], [23.32, 42.62], fetcher as unknown as typeof fetch);
  expect(n).toBe(2);
  expect(urls[0]).toMatch(/^https:\/\/tiles\.12apphub\.com\/trails\/13\/\d+\/\d+\.pbf$/);
  expect((await offlineTrails()).features).toHaveLength(2);
  deleteAreaTrails('area-1');
  expect((await offlineTrails()).features).toHaveLength(0);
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
