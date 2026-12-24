// Off-road trails from OpenStreetMap, classified by which machine fits and whether motors are allowed (same rules as tools/trails/classify.py).
// © OpenStreetMap contributors, ODbL.
import { VectorTile } from '@mapbox/vector-tile';
import Protobuf from 'pbf';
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

// Our own trail map: OSM tracks and paths, built monthly and served as vector tiles from tiles.12apphub.com.
export const TRAIL_TILES = 'https://tiles.12apphub.com/trails/{z}/{x}/{y}.pbf';
export const TRAIL_MIN_ZOOM = 9;
export const TRAIL_MAX_ZOOM = 14;

// Offline areas are saved as z13 tiles (about 5 km each), decoded to GeoJSON on the phone.
const Z = 13;
export function tilesFor(sw: [number, number], ne: [number, number], z = Z): [number, number][] {
  const n = 2 ** z;
  const tx = (lon: number) => Math.floor(((lon + 180) / 360) * n);
  const ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
  const out: [number, number][] = [];
  for (let x = tx(sw[0]); x <= tx(ne[0]); x++) for (let y = ty(ne[1]); y <= ty(sw[1]); y++) out.push([x, y]);
  return out;
}

export function decodeTile(buf: ArrayBuffer, x: number, y: number, z = Z): GeoJSON.Feature[] {
  const tile = new VectorTile(new Protobuf(new Uint8Array(buf)));
  const out: GeoJSON.Feature[] = [];
  for (const name of ['trails', 'official']) {
    const layer = tile.layers[name];
    if (!layer) continue;
    for (let i = 0; i < layer.length; i++) out.push(layer.feature(i).toGeoJSON(x, y, z) as GeoJSON.Feature);
  }
  return out;
}

const subs = new Set<() => void>();
export const onOfflineChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const changed = () => subs.forEach((f) => f());

const offDir = () => {
  const d = new Directory(Paths.document, 'trails-offline');
  if (!d.exists) d.create({ idempotent: true, intermediates: true });
  return d;
};

// Downloads the trails of an area for use without signal. Returns how many trails were saved.
export async function saveAreaTrails(name: string, sw: [number, number], ne: [number, number], fetcher: typeof fetch = fetch, max = 400) {
  const tiles = tilesFor(sw, ne).slice(0, max);
  const feats: GeoJSON.Feature[] = [];
  for (let i = 0; i < tiles.length; i += 8) {
    await Promise.all(tiles.slice(i, i + 8).map(async ([x, y]) => {
      const url = TRAIL_TILES.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y));
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetcher(url);
          if (r.status === 204) return;
          if (!r.ok) continue;
          feats.push(...decodeTile(await r.arrayBuffer(), x, y));
          return;
        } catch { /* retry once */ }
      }
    }));
  }
  new File(offDir(), name + '.json').write(JSON.stringify({ type: 'FeatureCollection', features: feats }));
  changed();
  return feats.length;
}

export async function offlineTrails(): Promise<GeoJSON.FeatureCollection> {
  const features: GeoJSON.Feature[] = [];
  for (const f of offDir().list()) {
    if (!(f instanceof File) || !f.name.endsWith('.json')) continue;
    try { features.push(...(JSON.parse(f.textSync()) as GeoJSON.FeatureCollection).features); } catch { /* skip a broken file */ }
  }
  return { type: 'FeatureCollection', features };
}

export function deleteAreaTrails(name: string) {
  const f = new File(offDir(), name + '.json');
  if (f.exists) f.delete();
  changed();
}
