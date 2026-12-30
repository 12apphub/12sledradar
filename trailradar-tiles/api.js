// Rider data for 12 TrailRadar: trail condition reports and the anonymous "where people ride" heatmap.
// Stored in D1 (binding DB). No accounts, no names: a device sends a random id, we keep only its hash (for limits).
export const KINDS = ['clear', 'mud', 'tree', 'water', 'closed', 'snow', 'dust'];
export const MODES = ['moto', 'atv', 'utv'];
export const REPORT_DAYS = 14;
export const CELL = 0.001; // heatmap cell size in degrees (~110 m north-south)
const MAX_REPORTS_DAY = 30, MAX_RIDES_DAY = 20, MAX_PTS = 20000, MAX_ROWS = 4000;
const DAY = 86400000;

const J = (o, status = 200) => Response.json(o, { status, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

async function hash(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('trailradar:' + s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function parseBbox(q) {
  const b = (q ?? '').split(',').map(Number);
  if (b.length !== 4 || b.some((x) => !Number.isFinite(x))) return null;
  const [w, s, e, n] = b;
  if (w >= e || s >= n || w < -180 || e > 180 || s < -90 || n > 90) return null;
  if (e - w > 3 || n - s > 3) return null; // zoomed out too far: the app only asks from zoom 9
  return { w, s, e, n };
}

// Unique heatmap cells crossed by one ride. Points are [lon, lat]; gaps longer than a cell are filled in.
export function cellsOf(pts) {
  const out = new Set();
  let prev = null;
  for (const p of pts) {
    if (!Array.isArray(p) || num(p[0], -180, 180) == null || num(p[1], -90, 90) == null) { prev = null; continue; }
    if (prev) {
      const steps = Math.min(200, Math.ceil(Math.max(Math.abs(p[0] - prev[0]), Math.abs(p[1] - prev[1])) / (CELL / 2)));
      if (steps > 100) { out.add(key(p[0], p[1])); prev = p; continue; } // a jump of over ~5 km is a GPS gap, not a trail
      for (let i = 1; i < steps; i++) out.add(key(prev[0] + ((p[0] - prev[0]) * i) / steps, prev[1] + ((p[1] - prev[1]) * i) / steps));
    }
    out.add(key(p[0], p[1]));
    prev = p;
  }
  return [...out].map((k) => k.split(',').map(Number));
}
const key = (lon, lat) => `${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`;

async function count(env, dev, kind, since) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM usage WHERE dev=? AND kind=? AND ts>?').bind(dev, kind, since).first();
  return r?.n ?? 0;
}

import { group } from './group.js';

export async function api(request, env, url, now = Date.now()) {
  const p = url.pathname;
  if (p.startsWith('/api/group/')) return group(request, env, url, now);
  if (request.method === 'OPTIONS') return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  if (p === '/api/reports' && request.method === 'GET') {
    const b = parseBbox(url.searchParams.get('bbox'));
    if (!b) return J({ error: 'bbox' }, 400);
    const { results } = await env.DB.prepare('SELECT id, lat, lon, kind, mode, ts FROM reports WHERE lon BETWEEN ? AND ? AND lat BETWEEN ? AND ? AND ts>? ORDER BY ts DESC LIMIT 300')
      .bind(b.w, b.e, b.s, b.n, now - REPORT_DAYS * DAY).all();
    return J({ reports: results });
  }
  if (p === '/api/heat' && request.method === 'GET') {
    const b = parseBbox(url.searchParams.get('bbox'));
    if (!b) return J({ error: 'bbox' }, 400);
    const { results } = await env.DB.prepare('SELECT cx, cy, n FROM heat WHERE cx BETWEEN ? AND ? AND cy BETWEEN ? AND ? ORDER BY n DESC LIMIT ?')
      .bind(Math.floor(b.w / CELL), Math.floor(b.e / CELL), Math.floor(b.s / CELL), Math.floor(b.n / CELL), MAX_ROWS).all();
    return J({ cell: CELL, cells: results.map((r) => [r.cx, r.cy, r.n]) });
  }
  if (request.method !== 'POST' || (p !== '/api/report' && p !== '/api/ride')) return J({ error: 'not found' }, 404);
  let body;
  try { body = await request.json(); } catch { return J({ error: 'json' }, 400); }
  if (p === '/api/report') {
    if (typeof body?.dev !== 'string' || body.dev.length < 16 || body.dev.length > 64) return J({ error: 'dev' }, 400);
    const dev = await hash(body.dev);
    const lat = num(body.lat, -90, 90), lon = num(body.lon, -180, 180);
    if (lat == null || lon == null || !KINDS.includes(body.kind) || !MODES.includes(body.mode)) return J({ error: 'fields' }, 400);
    if ((await count(env, dev, 'report', now - DAY)) >= MAX_REPORTS_DAY) return J({ error: 'limit' }, 429);
    const id = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO reports (id, lat, lon, kind, mode, ts, dev) VALUES (?,?,?,?,?,?,?)').bind(id, lat, lon, body.kind, body.mode, now, dev),
      env.DB.prepare('INSERT INTO usage (dev, kind, ts) VALUES (?,?,?)').bind(dev, 'report', now),
      env.DB.prepare('DELETE FROM reports WHERE ts<?').bind(now - 60 * DAY),
    ]);
    return J({ ok: true, id, ts: now });
  }
  // /api/ride: one finished ride, counted once. It carries no device id: rides cannot be linked to each other.
  // The daily limit uses a hash of the network address and the day, kept for 2 days only.
  const dev = await hash('ip:' + (request.headers.get('CF-Connecting-IP') ?? '-') + ':' + Math.floor(now / DAY));
  if (typeof body?.id !== 'string' || body.id.length < 8 || body.id.length > 64 || !Array.isArray(body.pts) || body.pts.length < 2 || body.pts.length > MAX_PTS) return J({ error: 'fields' }, 400);
  const rideKey = await hash('ride:' + body.id);
  if (await env.DB.prepare('SELECT 1 AS x FROM rides WHERE k=?').bind(rideKey).first()) return J({ ok: true, dup: true });
  if ((await count(env, dev, 'ride', now - DAY)) >= MAX_RIDES_DAY) return J({ error: 'limit' }, 429);
  const cells = cellsOf(body.pts);
  const up = env.DB.prepare('INSERT INTO heat (cx, cy, n) VALUES (?,?,1) ON CONFLICT(cx, cy) DO UPDATE SET n=n+1');
  const stm = [
    env.DB.prepare('INSERT INTO rides (k, ts) VALUES (?,?)').bind(rideKey, now),
    env.DB.prepare('INSERT INTO usage (dev, kind, ts) VALUES (?,?,?)').bind(dev, 'ride', now),
    env.DB.prepare('DELETE FROM usage WHERE ts<?').bind(now - 2 * DAY),
    ...cells.map(([x, y]) => up.bind(x, y)),
  ];
  for (let i = 0; i < stm.length; i += 500) await env.DB.batch(stm.slice(i, i + 500));
  return J({ ok: true, cells: cells.length });
}
