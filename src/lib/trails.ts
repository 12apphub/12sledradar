// Off-road trails from OpenStreetMap (Overpass API), classified by which machine fits and whether motors are allowed.
// © OpenStreetMap contributors, ODbL.
import { Directory, File, Paths } from 'expo-file-system';

export type Cls = 'moto' | 'atv' | 'all' | 'closed';
export type Legal = 'yes' | 'unknown' | 'no';
export type Tags = Record<string, string>;

const NO = /^(no|private|forestry|agricultural|delivery|military|discouraged)$/;
const YES = /^(yes|designated|permissive|official)$/;

export function width(tags: Tags): number | null {
  const w = parseFloat((tags.width ?? tags.est_width ?? '').replace(',', '.'));
  return Number.isFinite(w) && w > 0 ? w : null;
}

// Which class of machine fits this way, and are motor vehicles allowed on it.
export function classify(tags: Tags): { cls: Cls; legal: Legal } | null {
  const hw = tags.highway;
  if (!hw || !/^(track|path|bridleway|footway|cycleway)$/.test(hw)) return null;
  const openTag = [tags.motorcycle, tags.atv, tags.motor_vehicle, tags.motorcar].some((v) => v && YES.test(v));
  const closedTag = [tags.motor_vehicle, tags.vehicle, tags.access, tags.motorcycle].some((v) => v && NO.test(v));
  if (closedTag && !openTag) return { cls: 'closed', legal: 'no' };
  if (hw === 'footway' || hw === 'cycleway') return openTag ? { cls: 'moto', legal: 'yes' } : null;
  const w = width(tags);
  let cls: Cls;
  if (hw === 'track') {
    if (/^grade[12]$/.test(tags.tracktype ?? '') || (w != null && w >= 2.5)) cls = 'all';
    else cls = w != null && w < 1.3 ? 'moto' : 'atv';
  } else {
    cls = w != null && w >= 2.5 ? 'all' : (w != null && w >= 1.3) || (tags.atv && YES.test(tags.atv)) ? 'atv' : 'moto';
  }
  // Tracks are generally open unless signed otherwise; paths are often closed to motors by default, so "unknown".
  const legal: Legal = openTag || hw === 'track' ? 'yes' : 'unknown';
  return { cls, legal };
}

type OsmWay = { type: 'way'; id: number; tags?: Tags; geometry?: { lat: number; lon: number }[] };

export function toFeatures(elements: OsmWay[]): GeoJSON.Feature<GeoJSON.LineString>[] {
  const out: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  for (const e of elements) {
    if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
    const c = classify(e.tags ?? {});
    if (!c) continue;
    const tg = e.tags ?? {};
    out.push({
      type: 'Feature', id: e.id,
      properties: { id: e.id, cls: c.cls, legal: c.legal, hw: tg.highway, name: tg.name ?? '', surface: tg.surface ?? '',
        width: width(tg) ?? '', tracktype: tg.tracktype ?? '', smoothness: tg.smoothness ?? '' },
      geometry: { type: 'LineString', coordinates: e.geometry.map((g) => [g.lon, g.lat]) },
    });
  }
  return out;
}

// Map is split into z12 tiles (about 10 km) so each area is downloaded once and cached.
const Z = 12;
export function tilesFor(sw: [number, number], ne: [number, number]): [number, number][] {
  const n = 2 ** Z;
  const tx = (lon: number) => Math.floor(((lon + 180) / 360) * n);
  const ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
  const out: [number, number][] = [];
  for (let x = tx(sw[0]); x <= tx(ne[0]); x++) for (let y = ty(ne[1]); y <= ty(sw[1]); y++) out.push([x, y]);
  return out;
}
export function tileBBox([x, y]: [number, number]) {
  const n = 2 ** Z;
  const lon = (i: number) => (i / n) * 360 - 180;
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI;
  return { s: lat(y + 1), w: lon(x), n: lat(y), e: lon(x + 1) };
}

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const cache = new Map<string, GeoJSON.Feature<GeoJSON.LineString>[]>();
const pending = new Map<string, Promise<void>>();

// Downloaded areas are also kept on the phone, so trails show without signal.
const diskFile = (key: string) => {
  const d = new Directory(Paths.document, 'trails');
  if (!d.exists) d.create({ idempotent: true, intermediates: true });
  return new File(d, key.replace('/', '_') + '.json');
};

async function loadTile(t: [number, number], fetcher: typeof fetch) {
  const key = t.join('/');
  if (cache.has(key)) return;
  try { const f = diskFile(key); if (f.exists) { cache.set(key, JSON.parse(f.textSync())); return; } } catch { /* download */ }
  const b = tileBBox(t);
  const q = `[out:json][timeout:25];way["highway"~"^(track|path|bridleway|footway|cycleway)$"](${b.s},${b.w},${b.n},${b.e});out tags geom;`;
  for (const url of ENDPOINTS) {
    try {
      const r = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
      if (!r.ok) continue;
      const j = (await r.json()) as { elements: OsmWay[] };
      // Footways/cycleways only matter when motors are explicitly allowed; drop the rest to keep the map light.
      const feats = toFeatures(j.elements);
      cache.set(key, feats);
      try { diskFile(key).write(JSON.stringify(feats)); } catch { /* memory cache still works */ }
      return;
    } catch { /* try next server */ }
  }
}

// Loads trails for the visible area (at most 6 tiles). Returns all cached features for those tiles.
export async function trailsFor(sw: [number, number], ne: [number, number], fetcher: typeof fetch = fetch, max = 6) {
  const tiles = tilesFor(sw, ne).slice(0, max);
  await Promise.all(tiles.map((t) => {
    const k = t.join('/');
    if (!pending.has(k)) pending.set(k, loadTile(t, fetcher).finally(() => pending.delete(k)));
    return pending.get(k);
  }));
  const feats: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  for (const t of tiles) feats.push(...(cache.get(t.join('/')) ?? []));
  return { type: 'FeatureCollection' as const, features: feats };
}
