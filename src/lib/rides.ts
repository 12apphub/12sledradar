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

export function stats(pts: P[], endTime = pts.length ? pts[pts.length - 1][3] : 0): Stats {
  let metres = 0, moving = 0, climb = 0, maxSpeed = 0;
  let base = pts.length ? pts[0][2] : 0; // elevation reference, ignores GPS noise under 3 m
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    const dt = (pts[i][3] - pts[i - 1][3]) / 1000;
    metres += d;
    if (dt > 0 && dt < 60 && d / dt > 0.8) moving += dt;
    const sp = pts[i][4] >= 0 ? pts[i][4] : dt > 0 ? d / dt : 0;
    if (sp < 70) maxSpeed = Math.max(maxSpeed, sp);
    const alt = pts[i][2];
    if (alt - base >= 3) { climb += alt - base; base = alt; } else if (base - alt >= 3) base = alt;
  }
  const seconds = pts.length ? Math.max(0, (endTime - pts[0][3]) / 1000) : 0;
  return { metres, seconds, movingSeconds: moving, climb, maxSpeed, avgSpeed: moving > 0 ? metres / moving : 0 };
}

export function saveRide(r: Ride) {
  const f = new File(dir(), `${r.id}.json`);
  f.write(JSON.stringify(r));
}

export function listRides(): Ride[] {
  const out: Ride[] = [];
  for (const it of dir().list()) {
    if (!(it instanceof File) || !it.name.endsWith('.json')) continue;
    try { out.push(JSON.parse(it.textSync()) as Ride); } catch { /* skip broken file */ }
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
  const pts = r.points.map((p) => `<trkpt lat="${p[1].toFixed(7)}" lon="${p[0].toFixed(7)}"><ele>${p[2].toFixed(1)}</ele><time>${new Date(p[3]).toISOString()}</time></trkpt>`).join('\n');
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
