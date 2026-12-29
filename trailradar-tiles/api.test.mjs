// Local check of the rider-data API against a real SQLite database shaped like Cloudflare D1.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { api, cellsOf, parseBbox, CELL } from './api.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => db.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: db.prepare(sql).all(...args) }),
  run: async () => db.prepare(sql).run(...args),
});
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (list) => { db.exec('BEGIN'); for (const s of list) await s.run(); db.exec('COMMIT'); } } };
const call = async (method, path, body, now) => {
  const url = new URL('https://tiles.12apphub.com' + path);
  const r = await api(new Request(url, { method, body: body ? JSON.stringify(body) : undefined }), env, url, now);
  return { status: r.status, json: await r.json() };
};
const dev = 'test-device-0123456789abcdef', now = Date.UTC(2026, 11, 29);

// Bounding box rules
assert.equal(parseBbox('23,42,24,43')?.w, 23);
assert.equal(parseBbox('23,42,30,43'), null, 'too wide');
assert.equal(parseBbox('x'), null);

// Reports: saved, found by area, wrong fields refused, old ones hidden, per-device limit
let r = await call('POST', '/api/report', { dev, lat: 42.6, lon: 23.3, kind: 'mud', mode: 'moto' }, now);
assert.equal(r.status, 200);
assert.equal((await call('POST', '/api/report', { dev, lat: 42.6, lon: 23.3, kind: 'lava', mode: 'moto' }, now)).status, 400);
assert.equal((await call('POST', '/api/report', { dev: 'short', lat: 42.6, lon: 23.3, kind: 'mud', mode: 'moto' }, now)).status, 400);
r = await call('GET', '/api/reports?bbox=23,42,24,43', null, now + 3600e3);
assert.equal(r.json.reports.length, 1);
assert.equal(r.json.reports[0].kind, 'mud');
assert.equal(r.json.reports[0].dev, undefined, 'device id never leaves the server');
assert.equal((await call('GET', '/api/reports?bbox=10,42,11,43', null, now)).json.reports.length, 0);
assert.equal((await call('GET', '/api/reports?bbox=23,42,24,43', null, now + 15 * 86400e3)).json.reports.length, 0, '14 days old: gone');
for (let i = 0; i < 29; i++) await call('POST', '/api/report', { dev, lat: 42.6, lon: 23.3, kind: 'clear', mode: 'atv' }, now + i);
assert.equal((await call('POST', '/api/report', { dev, lat: 42.6, lon: 23.3, kind: 'clear', mode: 'atv' }, now + 100)).status, 429);

// Heatmap: a 2 km ride north, gaps filled, counted once per ride, two rides = 2
const pts = Array.from({ length: 11 }, (_, i) => [23.3, 42.6 + i * 0.0018]);
assert.ok(cellsOf(pts).length >= 18 && cellsOf(pts).length <= 22, 'cells along 2 km: ' + cellsOf(pts).length);
assert.equal(cellsOf([[23.3, 42.6], [24.3, 42.6]]).length, 2, 'a 80 km jump is not drawn');
r = await call('POST', '/api/ride', { id: 'ride-0001', pts }, now);
assert.equal(r.status, 200);
assert.equal((await call('POST', '/api/ride', { id: 'ride-0001', pts }, now)).json.dup, true);
await call('POST', '/api/ride', { id: 'ride-0002', pts }, now);
r = await call('GET', '/api/heat?bbox=23.2,42.5,23.4,42.7', null, now);
assert.equal(r.json.cell, CELL);
assert.ok(r.json.cells.length >= 18);
assert.ok(r.json.cells.every((c) => c[2] === 2), 'two riders on every cell');
assert.equal((await call('POST', '/api/ride', { id: 'ride-0003', pts: [[23.3, 42.6]] }, now)).status, 400);
for (let i = 0; i < 18; i++) { const x = await call('POST', '/api/ride', { id: 'ride-extra-' + i, pts }, now); if (x.status !== 200) console.log(i, x.status, x.json); }
assert.equal((await call('POST', '/api/ride', { id: 'ride-over', pts }, now)).status, 429, 'daily ride limit');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM rides').get().n, 20);
console.log('api ok');
