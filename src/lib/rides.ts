// Saved rides: one JSON file per ride in the app's Documents folder.
import { Directory, File, Paths } from 'expo-file-system';

import type { Mode } from '@/lib/theme';

// [longitude, latitude, altitude m, time ms, speed m/s]
export type P = [number, number, number, number, number];

export type Stats = { metres: number; seconds: number; movingSeconds: number; climb: number; maxSpeed: number; avgSpeed: number };

export type Ride = { id: string; name: string; mode: Mode; start: number; points: P[]; stats: Stats };

const dir = () => {
  const d = new Directory(Paths.document, 'rides');
  if (!d.exists) d.create({ idempotent: true, intermediates: true });
  return d;
};

export function dist(a: P, b: P) {
  const r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

// Altitude 0 means "no usable altitude" (the phone gave none, or it was too inaccurate).
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

// Total climb from GPS altitude: unusable fixes are skipped, a running median removes spikes and a running
// average removes the slow wander of GPS altitude; then only changes of 10 m or more count.
export function climbOf(pts: P[]) {
  const alts = pts.map((p) => p[2]).filter((a) => Number.isFinite(a) && a !== 0);
  if (alts.length < 2) return 0;
  const win = (i: number, w: number) => [Math.max(0, i - (w >> 1)), Math.min(alts.length, i + (w >> 1) + 1)] as const;
  const short = alts.length < 50; // e.g. a hand-drawn GPX route: too few points to smooth
  const med = alts.map((_, i) => median(alts.slice(...win(i, short ? 1 : 9))));
  const sm = med.map((_, i) => { const [x, y] = win(i, short ? 1 : 15); let t = 0; for (let j = x; j < y; j++) t += med[j]; return t / (y - x); });
  let climb = 0, ref = sm[0];
  for (const v of sm) {
    if (v - ref >= 10) { climb += v - ref; ref = v; } else if (ref - v >= 10) ref = v;
  }
  return climb;
}

const MAX_SPEED = 70; // m/s (252 km/h): anything faster is a GPS error

// Fastest speed held for 3 readings in a row, so a single GPS jump can't become the top speed.
export function maxSpeedOf(speeds: number[]) {
  let best = 0;
  for (let i = 2; i < speeds.length; i++) {
    const held = Math.min(speeds[i - 2], speeds[i - 1], speeds[i]);
    if (held <= MAX_SPEED) best = Math.max(best, held);
  }
  if (speeds.length && speeds.length < 3) best = Math.max(0, ...speeds.filter((v) => v <= MAX_SPEED));
  return best;
}

export function stats(pts: P[], endTime = pts.length ? pts[pts.length - 1][3] : 0): Stats {
  let metres = 0, moving = 0;
  const speeds: number[] = [];
  let a = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const d = dist(a, p);
    const dt = (p[3] - a[3]) / 1000;
    if (dt <= 0) continue;
    const doppler = p[4] >= 0 ? p[4] : -1;
    // Standing still: GPS jitter must not add distance.
    if (doppler >= 0 && doppler < 0.5 && d < 20) continue;
    if (d / dt > MAX_SPEED * 1.5) continue; // a jump to a wrong position: skip the point
    metres += d;
    if (d / dt > 0.8 && dt < 900) moving += dt; // gaps up to 15 min while moving still count (screen locked)
    if (doppler >= 0) speeds.push(doppler);
    else if (dt >= 3) speeds.push(d / dt);
    a = p;
  }
  const seconds = pts.length ? Math.max(0, (endTime - pts[0][3]) / 1000) : 0;
  return { metres, seconds, movingSeconds: moving, climb: climbOf(pts), maxSpeed: maxSpeedOf(speeds), avgSpeed: moving > 0 ? metres / moving : 0 };
}

export function saveRide(r: Ride) {
  const f = new File(dir(), `${r.id}.json`);
  f.write(JSON.stringify(r));
}

export function listRides(): Ride[] {
  const out: Ride[] = [];
  for (const it of dir().list()) {
    if (!(it instanceof File) || !it.name.endsWith('.json')) continue;
    try { const r = JSON.parse(it.textSync()) as Ride; if (r.points?.length > 1 && !r.id.startsWith('gpx')) r.stats = { ...stats(r.points), seconds: r.stats.seconds }; out.push(r); } catch { /* skip broken file */ }
  }
  return out.sort((a, b) => b.start - a.start);
}

export function deleteRide(id: string) {
  const f = new File(dir(), `${id}.json`);
  if (f.exists) f.delete();
}

export function renameRide(r: Ride, name: string) {
  saveRide({ ...r, name: name.trim() || r.name });
}

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c] ?? c);

// Writes the ride as a GPX file in the cache folder and returns its address for sharing.
export function gpxFile(r: Ride) {
  const pts = r.points.map((p) => `<trkpt lat="${p[1].toFixed(7)}" lon="${p[0].toFixed(7)}">${p[2] !== 0 ? `<ele>${p[2].toFixed(1)}</ele>` : ''}<time>${new Date(p[3]).toISOString()}</time></trkpt>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="12 TrailRadar" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${esc(r.name)}</name><time>${new Date(r.start).toISOString()}</time></metadata>\n<trk><name>${esc(r.name)}</name><trkseg>\n${pts}\n</trkseg></trk>\n</gpx>\n`;
  const safe = r.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'ride';
  const f = new File(Paths.cache, `${safe}.gpx`);
  f.write(xml);
  return f.uri;
}

// Reads a GPX file (tracks, routes or waypoints) into a ride that can be viewed and navigated.
export function parseGpx(xml: string, fallbackName: string, mode: Mode): Ride | null {
  const pts: P[] = [];
  const re = /<(trkpt|rtept)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
  let m: RegExpExecArray | null;
  let t0 = Date.now();
  while ((m = re.exec(xml))) {
    const lat = parseFloat(/lat\s*=\s*["']([-\d.]+)/.exec(m[2])?.[1] ?? '');
    const lon = parseFloat(/lon\s*=\s*["']([-\d.]+)/.exec(m[2])?.[1] ?? '');
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const body = m[4] ?? '';
    const ele = parseFloat(/<ele>([^<]+)<\/ele>/.exec(body)?.[1] ?? '0') || 0;
    const tm = Date.parse(/<time>([^<]+)<\/time>/.exec(body)?.[1] ?? '');
    pts.push([lon, lat, ele, Number.isFinite(tm) ? tm : t0++, -1]);
  }
  if (pts.length < 2) return null;
  const name = (/<name>(?:<!\[CDATA\[)?([^<\]]+)/.exec(xml)?.[1] ?? fallbackName).trim();
  const start = pts[0][3];
  return { id: 'gpx' + Date.now(), name, mode, start, points: pts, stats: stats(pts) };
}
