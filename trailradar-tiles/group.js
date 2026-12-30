// Group rides: friends join with a 6-letter code and see each other on the map; SOS goes to everyone in the group.
// A group lives 24 hours (renewed while used); then the group and every position in it are deleted.
const J = (o, status = 200) => Response.json(o, { status, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to read out loud
const HOURS = 3600000, LIFE = 24 * HOURS, MAX_MEMBERS = 30;
const MODES = ['moto', 'atv', 'utv'];
const rand = (n, abc = LETTERS) => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => abc[x % abc.length]).join(''); };
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const cleanName = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) : '');

// Anti-abuse: per network address per day (hashed, kept 2 days), like rides in api.js.
// Counted per phone (its random id) and, much looser, per network address (many phones can share one).
const LIMITS = { gcreate: 20, gjoin: 60, ipgcreate: 300, ipgjoin: 600 };
async function overLimit(env, who, kind, now) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('trailradar:' + who + ':' + Math.floor(now / 86400000)));
  const dev = [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM usage WHERE dev=? AND kind=? AND ts>?').bind(dev, kind, now - 86400000).first();
  if ((r?.n ?? 0) >= LIMITS[kind]) return true;
  await env.DB.prepare('INSERT INTO usage (dev, kind, ts) VALUES (?,?,?)').bind(dev, kind, now).run();
  return false;
}

async function join(env, code, body, now) {
  const name = cleanName(body.name);
  if (!name || !MODES.includes(body.mode)) return J({ error: 'fields' }, 400);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE code=?').bind(code).first();
  if ((n?.n ?? 0) >= MAX_MEMBERS) return J({ error: 'full' }, 409);
  const mid = rand(8, 'abcdefghijklmnopqrstuvwxyz0123456789'), key = rand(24, 'abcdefghijklmnopqrstuvwxyz0123456789');
  await env.DB.prepare('INSERT INTO members (code, mid, key, name, mode) VALUES (?,?,?,?,?)').bind(code, mid, key, name, body.mode).run();
  return J({ code, mid, key, expires: now + LIFE });
}

async function me(env, body, now) {
  const code = typeof body.code === 'string' ? body.code.toUpperCase() : '';
  const m = await env.DB.prepare('SELECT m.mid, m.key FROM members m JOIN groups g ON g.code=m.code WHERE m.code=? AND m.mid=? AND g.expires>?').bind(code, body.mid ?? '', now).first();
  return m && m.key === body.key ? code : null;
}

export async function group(request, env, url, now = Date.now()) {
  if (request.method !== 'POST') return J({ error: 'method' }, 405);
  let body;
  try { body = await request.json(); } catch { return J({ error: 'json' }, 400); }
  const p = url.pathname;
  // Ended groups and every position in them are deleted on any group request.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM members WHERE code IN (SELECT code FROM groups WHERE expires<?)').bind(now),
    env.DB.prepare('DELETE FROM groups WHERE expires<?').bind(now),
  ]);
  const ip = 'ip:' + (request.headers.get('CF-Connecting-IP') ?? '-');
  const dev = typeof body.dev === 'string' && body.dev.length >= 16 && body.dev.length <= 64 ? 'dev:' + body.dev : ip;
  if (p === '/api/group/create') {
    if ((await overLimit(env, dev, 'gcreate', now)) || (await overLimit(env, ip, 'ipgcreate', now))) return J({ error: 'limit' }, 429);
    let code = '';
    for (let i = 0; i < 5 && !code; i++) {
      const c = rand(6);
      const r = await env.DB.prepare('INSERT OR IGNORE INTO groups (code, created, expires) VALUES (?,?,?)').bind(c, now, now + LIFE).run();
      if (r.meta?.changes ?? r.changes) code = c;
    }
    if (!code) return J({ error: 'busy' }, 503);
    return join(env, code, body, now);
  }
  if (p === '/api/group/join') {
    if ((await overLimit(env, dev, 'gjoin', now)) || (await overLimit(env, ip, 'ipgjoin', now))) return J({ error: 'limit' }, 429); // also stops guessing codes
    const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const g = await env.DB.prepare('SELECT code FROM groups WHERE code=? AND expires>?').bind(code, now).first();
    if (!g) return J({ error: 'nogroup' }, 404);
    return join(env, code, body, now);
  }
  const code = await me(env, body, now);
  if (!code) return J({ error: 'auth' }, 403);
  if (p === '/api/group/pos') {
    const lat = num(body.lat, -90, 90), lon = num(body.lon, -180, 180);
    if (lat == null || lon == null) return J({ error: 'fields' }, 400);
    await env.DB.batch([
      env.DB.prepare('UPDATE members SET lat=?, lon=?, ts=?, sos=?, mode=? WHERE code=? AND mid=?')
        .bind(lat, lon, now, body.sos ? 1 : 0, MODES.includes(body.mode) ? body.mode : 'moto', code, body.mid),
      env.DB.prepare('UPDATE groups SET expires=? WHERE code=?').bind(now + LIFE, code),
    ]);
  } else if (p === '/api/group/leave') {
    await env.DB.prepare('DELETE FROM members WHERE code=? AND mid=?').bind(code, body.mid).run();
    return J({ ok: true });
  } else if (p === '/api/group/members') {
    // SOS must get through even when the phone has no position.
    if (typeof body.sos === 'boolean') await env.DB.prepare('UPDATE members SET sos=? WHERE code=? AND mid=?').bind(body.sos ? 1 : 0, code, body.mid).run();
  } else return J({ error: 'not found' }, 404);
  const { results } = await env.DB.prepare('SELECT mid, name, mode, lat, lon, ts, sos FROM members WHERE code=?').bind(code).all();
  const g = await env.DB.prepare('SELECT expires FROM groups WHERE code=?').bind(code).first();
  return J({ code, expires: g?.expires ?? now, members: results.map((r) => ({ ...r, sos: !!r.sos, me: r.mid === body.mid })) });
}
