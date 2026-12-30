// Local check of group rides against SQLite shaped like D1.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { api } from './api.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; } });
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); } } };
const call = async (path, body, now) => { const url = new URL('https://tiles.12apphub.com/api/group/' + path);
  const r = await api(new Request(url, { method: 'POST', body: JSON.stringify(body) }), env, url, now); return { status: r.status, json: await r.json() }; };
const t0 = Date.UTC(2026, 11, 30, 8);

const a = (await call('create', { name: 'Kaloyan', mode: 'moto' }, t0)).json;
assert.match(a.code, /^[A-Z2-9]{6}$/);
const b = (await call('join', { code: a.code.toLowerCase(), name: '<b>Ivo</b>', mode: 'atv' }, t0)).json;
assert.equal(b.code, a.code, 'code works in small letters too');
assert.equal((await call('join', { code: 'ZZZZZZ', name: 'X', mode: 'moto' }, t0)).status, 404);
assert.equal((await call('join', { code: a.code, name: '', mode: 'moto' }, t0)).status, 400);

let r = await call('pos', { code: a.code, mid: a.mid, key: a.key, lat: 42.6, lon: 23.3, mode: 'moto' }, t0 + 1000);
assert.equal(r.json.members.length, 2);
assert.equal(r.json.members.find((m) => m.me).name, 'Kaloyan');
assert.equal(r.json.members.find((m) => !m.me).name, 'bIvo/b', 'no markup in names');
assert.equal(r.json.members[0].key, undefined, 'secret keys never sent to others');
assert.equal((await call('pos', { code: a.code, mid: a.mid, key: 'wrong', lat: 1, lon: 1 }, t0)).status, 403, 'nobody can fake a member');

// SOS reaches the others
await call('pos', { code: a.code, mid: b.mid, key: b.key, lat: 42.61, lon: 23.31, mode: 'atv', sos: true }, t0 + 2000);
r = await call('members', { code: a.code, mid: a.mid, key: a.key }, t0 + 3000);
assert.equal(r.json.members.find((m) => m.mid === b.mid).sos, true);

// SOS without a GPS position still reaches the group
await call('members', { code: a.code, mid: a.mid, key: a.key, sos: true }, t0 + 3500);
r = await call('members', { code: a.code, mid: b.mid, key: b.key }, t0 + 3600);
assert.equal(r.json.members.find((m) => m.mid === a.mid).sos, true);

// Guessing codes is limited
let last;
for (let i = 0; i < 70; i++) last = await call('join', { dev: 'guesser-0123456789', code: 'AAAAA' + (i % 10), name: 'x', mode: 'moto' }, t0);
assert.equal(last.status, 429);
// another phone on the same network can still join
const mia = (await call('join', { dev: 'friend-0123456789ab', code: a.code, name: 'Mia', mode: 'moto' }, t0)).json;
assert.ok(mia.mid);
await call('leave', { code: a.code, mid: mia.mid, key: mia.key }, t0);

// Leaving removes the position
await call('leave', { code: a.code, mid: b.mid, key: b.key }, t0 + 4000);
r = await call('members', { code: a.code, mid: a.mid, key: a.key }, t0 + 5000);
assert.equal(r.json.members.length, 1);

// Used groups stay alive; 24 h after the last use the group and positions are gone
assert.equal((await call('members', { code: a.code, mid: a.mid, key: a.key }, t0 + 23 * 3600e3)).status, 200);
assert.equal((await call('members', { code: a.code, mid: a.mid, key: a.key }, t0 + 26 * 3600e3)).status, 403);
await call('members', { code: 'NONE', mid: 'x', key: 'y' }, t0 + 26 * 3600e3); // any request cleans up
assert.equal(db.prepare('SELECT COUNT(*) n FROM members WHERE code=?').get(a.code).n, 0, 'old positions deleted');
console.log('group ok');
