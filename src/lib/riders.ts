// What other riders tell us: trail condition reports ("mud", "fallen tree"…) and the anonymous heatmap of where
// people really ride. Server: our Cloudflare Worker at tiles.12apphub.com (D1 database). Nothing is tied to a name.
// Things sent without signal wait in a small queue on the phone and go out later.
import { File, Paths } from 'expo-file-system';

import { dist, type P, type Ride } from '@/lib/rides';
import { settings } from '@/lib/settings';
import type { Mode } from '@/lib/theme';

export const API = 'https://tiles.12apphub.com/api';
export const KINDS = ['clear', 'mud', 'tree', 'water', 'closed', 'snow', 'dust'] as const;
export type Kind = (typeof KINDS)[number];
export type Report = { id: string; lat: number; lon: number; kind: Kind; mode: Mode; ts: number };
export type Bbox = [number, number, number, number]; // west, south, east, north

export const KIND_ICON: Record<Kind, string> = { clear: '✅', mud: '🟤', tree: '🌲', water: '💧', closed: '⛔', snow: '❄️', dust: '💨' };
export const KIND_COLOR: Record<Kind, string> = { clear: '#4CD964', mud: '#8B5A2B', tree: '#2E7D32', water: '#2F80ED', closed: '#E5322D', snow: '#B8E3FF', dust: '#D9B36C' };

const PRIVACY_M = 500; // nothing within 500 m of where a ride starts or ends (home, garage) is ever sent
const MAX_KMH = 80;    // faster than this is a car on a road, not trail riding

type Job = { path: 'report' | 'ride'; body: Record<string, unknown> };
const qFile = () => new File(Paths.document, 'rider-queue.json');
const readQ = (): Job[] => { try { const f = qFile(); return f.exists ? JSON.parse(f.textSync()) : []; } catch { return []; } };
const writeQ = (q: Job[]) => { try { qFile().write(JSON.stringify(q.slice(-50))); } catch { /* ignore */ } };

async function post(job: Job): Promise<'ok' | 'retry' | 'drop'> {
  // Rides go without the phone id, so the server cannot link one rider's rides together.
  const body = job.path === 'report' ? { ...job.body, dev: settings.get().dev } : job.body;
  try {
    const r = await fetch(`${API}/${job.path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) return 'ok';
    return r.status === 429 || r.status >= 500 ? 'retry' : 'drop';
  } catch { return 'retry'; }
}

// Every queue change runs one after another on this chain, so nothing added during a send gets lost.
let chain: Promise<void> = Promise.resolve();
const run = (f: () => Promise<void>) => (chain = chain.then(f, f));
async function sendAll() {
  const left: Job[] = [];
  for (const j of readQ()) {
    // A ride waiting without signal is dropped if the rider has since switched sharing off.
    if (j.path === 'ride' && settings.get().shareRides !== true) continue;
    if ((await post(j)) === 'retry') left.push(j);
  }
  writeQ(left);
}
// Send everything waiting in the queue; what fails for lack of signal stays for next time.
export const flush = () => run(sendAll);
const send = (job: Job) => run(async () => { writeQ([...readQ(), job]); await sendAll(); });
// Switching sharing off also clears rides still waiting to be sent.
settings.subscribe(() => { if (settings.get().shareRides !== true && readQ().some((j) => j.path === 'ride')) run(async () => writeQ(readQ().filter((j) => j.path !== 'ride'))); });

const subs = new Set<() => void>();
export const onReportsChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
// Own reports show on the map at once, even before the server has them.
let mine: Report[] = [];

export async function sendReport(lat: number, lon: number, kind: Kind, mode: Mode) {
  const ts = Date.now();
  mine = [...mine, { id: 'local-' + ts, lat, lon, kind, mode, ts }];
  subs.forEach((f) => f());
  await send({ path: 'report', body: { lat: +lat.toFixed(5), lon: +lon.toFixed(5), kind, mode } });
}

export async function fetchReports(b: Bbox): Promise<Report[]> {
  let server: Report[] = [];
  try {
    const r = await fetch(`${API}/reports?bbox=${b.map((x) => x.toFixed(4)).join(',')}`);
    if (r.ok) server = ((await r.json()) as { reports: Report[] }).reports;
  } catch { /* offline: show own reports only */ }
  mine = mine.filter((m) => Date.now() - m.ts < 14 * 86400000);
  const inBox = mine.filter((m) => m.lon >= b[0] && m.lat >= b[1] && m.lon <= b[2] && m.lat <= b[3]);
  // Drop own local copies the server already returned (same place, same kind, within a minute).
  const fresh = inBox.filter((m) => !server.some((s) => s.kind === m.kind && Math.abs(s.ts - m.ts) < 60000 && Math.abs(s.lat - m.lat) < 1e-4 && Math.abs(s.lon - m.lon) < 1e-4));
  return [...server, ...fresh];
}

export async function fetchHeat(b: Bbox): Promise<GeoJSON.FeatureCollection> {
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
  try {
    const r = await fetch(`${API}/heat?bbox=${b.map((x) => x.toFixed(4)).join(',')}`);
    if (!r.ok) return empty;
    const { cell, cells } = (await r.json()) as { cell: number; cells: [number, number, number][] };
    return { type: 'FeatureCollection', features: cells.map(([x, y, n]) => ({ type: 'Feature', properties: { n },
      geometry: { type: 'Point', coordinates: [(x + 0.5) * cell, (y + 0.5) * cell] } })) };
  } catch { return empty; }
}

// The part of a ride that goes on the heatmap: nothing within 500 m of the start or end (straight line and along
// the track, so idling or circling at home never counts), no car-speed stretches,
// thinned to one point every ~25 m. Returns [lon, lat] pairs.
export function heatPoints(points: P[]): [number, number][] {
  if (points.length < 2) return [];
  const along: number[] = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + dist(points[i - 1], points[i]));
  const total = along[along.length - 1];
  if (total < 2 * PRIVACY_M + 100) return [];
  const a = points[0], z = points[points.length - 1];
  const out: [number, number][] = [];
  let last: P | null = null;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[i - 1];
    if (along[i] < PRIVACY_M || along[i] > total - PRIVACY_M || dist(a, p) < PRIVACY_M || dist(z, p) < PRIVACY_M) { last = null; continue; }
    const dt = q ? (p[3] - q[3]) / 1000 : 0;
    if (q && dt > 0 && (dist(q, p) / dt) * 3.6 > MAX_KMH) { last = null; out.push([NaN, NaN]); continue; }
    if (last && dist(last, p) < 25) continue;
    out.push([+p[0].toFixed(5), +p[1].toFixed(5)]);
    last = p;
  }
  // NaN pairs mark breaks (car stretches); the server never joins across them.
  return out;
}

// Adds a finished ride to the riding map, if the rider agreed. Imported GPX files are never sent.
export async function shareRide(r: Ride) {
  if (settings.get().shareRides !== true) return;
  const pts = heatPoints(r.points).map(([a, b]) => (Number.isFinite(a) ? [a, b] : null));
  if (pts.filter(Boolean).length < 2) return;
  // A random token instead of the ride's start time: it only stops the same ride counting twice.
  const token = Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
  await send({ path: 'ride', body: { id: token, pts } });
}
