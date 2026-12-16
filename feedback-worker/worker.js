// 12 SledRadar – ideas & feedback from the app.
// POST /api/fb            new message from the app -> saved in D1, e-mail to the owner
// GET  /api/fb/replies    the app asks for team replies to its own messages (by secret keys kept on the phone)
// POST /api/rr            "Rode here today" report (preset choices only) · GET /api/rr?spots=… last 48 h
// POST /api/rr/flag       anyone can flag a wrong report (3 flags hide it) · POST /api/rr/delete  author deletes by secret key
// GET  /admin             owner page (password = ADMIN_KEY secret) to read and answer
import { EmailMessage } from 'cloudflare:email';

const TOPICS = ['area', 'idea', 'easier', 'bug', 'other'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Admin', 'Access-Control-Max-Age': '86400' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
async function sha(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24); }
function same(a, b) { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

async function notify(env, row) {
  if (!env.MAILER || !env.NOTIFY_TO) return;
  const from = env.NOTIFY_FROM || 'feedback@12apphub.com';
  const subj = `12 SledRadar: ${row.topic} (${row.region || '?'}/${row.lang || '?'}) #${row.id}`;
  const body = `${row.text}\n\n---\nTopic: ${row.topic}\nRegion: ${row.region}  Language: ${row.lang}  App: ${row.ver}\nContext: ${row.ctx || '-'}\nE-mail: ${row.email || '(none)'}\n\nAnswer in the app: https://api.12apphub.com/admin#${row.id}\n`;
  const raw = [`From: 12 SledRadar <${from}>`, `To: ${env.NOTIFY_TO}`, row.email ? `Reply-To: ${row.email}` : null, `Subject: =?UTF-8?B?${b64(subj)}?=`,
    `Message-ID: <fb${row.id}.${rnd(6)}@12apphub.com>`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(body).replace(/.{76}/g, '$&\r\n')].filter(x => x !== null).join('\r\n');
  try { await env.MAILER.send(new EmailMessage(from, env.NOTIFY_TO, raw)); } catch (e) { console.log('mail failed', e.message); }
}

async function newMsg(req, env, ctx) {
  let d; try { d = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  if (d.hp) return json({ ok: true, key: rnd(16) }); // honeypot field filled by bots
  const text = clip(d.text, 4000); if (text.length < 3) return json({ error: 'empty' }, 400);
  const topic = TOPICS.includes(d.topic) ? d.topic : 'other';
  let email = clip(d.email, 200); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = '';
  const iph = await sha((req.headers.get('CF-Connecting-IP') || '') + (env.ADMIN_KEY || ''));
  const day = Date.now() - 864e5;
  const n = await env.DB.prepare('SELECT COUNT(*) c FROM fb WHERE iph=? AND at>?').bind(iph, day).first('c');
  if (n >= 20) return json({ error: 'too many' }, 429);
  const key = clip(d.key, 64).replace(/[^a-f0-9]/g, '') || rnd(16);
  const row = { key, at: Date.now(), topic, text, email, region: clip(d.region, 8), lang: clip(d.lang, 8), ver: clip(d.ver, 16), ctx: clip(d.ctx, 300), iph };
  const r = await env.DB.prepare('INSERT OR IGNORE INTO fb(key,at,topic,text,email,region,lang,ver,ctx,iph) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(row.key, row.at, row.topic, row.text, row.email, row.region, row.lang, row.ver, row.ctx, row.iph).run();
  if (r.meta.changes) { row.id = r.meta.last_row_id; ctx.waitUntil(notify(env, row)); }
  return json({ ok: true, key });
}

async function replies(url, env) {
  const keys = (url.searchParams.get('keys') || '').split(',').map(k => k.replace(/[^a-f0-9]/g, '')).filter(k => k.length >= 16).slice(0, 50);
  if (!keys.length) return json({ replies: [] });
  const q = await env.DB.prepare(`SELECT key, reply, reply_at FROM fb WHERE reply IS NOT NULL AND key IN (${keys.map(() => '?').join(',')})`).bind(...keys).all();
  return json({ replies: q.results || [] });
}


// ---------- "Rode here today" rider reports ----------
const SURF = ['powder', 'packed', 'crust', 'wet', 'deep', 'drift', 'thin', 'water', 'fog', 'closed'];
const ipHash = (req, env) => sha((req.headers.get('CF-Connecting-IP') || '') + (env.ADMIN_KEY || ''));
let devOK = false;
async function devCol(env) { if (devOK) return; try { await env.DB.prepare('ALTER TABLE rr ADD COLUMN dev TEXT').run(); } catch (e) { } devOK = true; }
async function rrNew(req, env) {
  let d; try { d = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const spot = clip(d.spot, 40); if (!/^[a-z0-9_-]{2,40}$/.test(spot)) return json({ error: 'spot' }, 400);
  const tags = [...new Set(String(d.surf || '').split(','))].filter(k => SURF.includes(k)).slice(0, 3); const surf = tags.length ? tags.join(',') : null; const vote = [-1, 0, 1].includes(d.vote) ? d.vote : null;
  if (!surf || vote === null) return json({ error: 'choice' }, 400);
  const key = clip(d.key, 64).replace(/[^a-f0-9]/g, ''); if (key.length < 16) return json({ error: 'key' }, 400);
  const iph = await ipHash(req, env), now = Date.now();
  // Many riders can share one IP (hotel Wi-Fi, mobile carrier), so the per-IP cap is generous; one report per phone per spot per 6 h.
  const n = await env.DB.prepare('SELECT COUNT(*) c FROM rr WHERE iph=? AND at>?').bind(iph, now - 864e5).first('c');
  if (n >= 80) return json({ error: 'too many' }, 429);
  await devCol(env);
  const dev = await sha('dev' + (clip(d.dev, 64).replace(/[^a-f0-9]/g, '') || key));
  const dup = await env.DB.prepare('SELECT id FROM rr WHERE dev=? AND spot=? AND at>?').bind(dev, spot, now - 6 * 3600e3).first('id');
  if (dup) return json({ error: 'already' }, 429);
  const r = await env.DB.prepare('INSERT OR IGNORE INTO rr(key,spot,at,surf,vote,lang,iph,dev) VALUES(?,?,?,?,?,?,?,?)').bind(key, spot, now, surf, vote, clip(d.lang, 8), iph, dev).run();
  return json({ ok: true, id: r.meta.last_row_id, at: now });
}
async function rrList(url, env) {
  const spots = (url.searchParams.get('spots') || '').split(',').filter(x => /^[a-z0-9_-]{2,40}$/.test(x)).slice(0, 80);
  if (!spots.length) return json({ spots: {} });
  await rrvTable(env);
  const q = await env.DB.prepare(`SELECT id,spot,at,surf,vote,(SELECT COUNT(*) FROM rrv WHERE rid=rr.id AND v=1) yes FROM rr WHERE hidden=0 AND at>? AND spot IN (${spots.map(() => '?').join(',')}) ORDER BY at DESC LIMIT 3000`)
    .bind(Date.now() - 48 * 3600e3, ...spots).all();
  const o = {}, tot = {};
  for (const x of q.results || []) {
    const T = tot[x.spot] = tot[x.spot] || { n: 0, up: 0, dn: 0, tags: {} }; T.n++; if (x.vote > 0) T.up++; if (x.vote < 0) T.dn++;
    for (const k of String(x.surf).split(',')) T.tags[k] = (T.tags[k] || 0) + 1;
    (o[x.spot] = o[x.spot] || []).length < 30 && o[x.spot].push({ id: x.id, at: x.at, surf: x.surf, vote: x.vote, yes: x.yes });
  }
  return new Response(JSON.stringify({ spots: o, totals: tot }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'max-age=60', ...CORS } });
}
async function rrCounts(env) {
  const q = await env.DB.prepare('SELECT spot, COUNT(*) n FROM rr WHERE hidden=0 AND at>? GROUP BY spot').bind(Date.now() - 48 * 3600e3).all();
  const o = {}; for (const x of q.results || []) o[x.spot] = x.n;
  return new Response(JSON.stringify({ counts: o }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'max-age=120', ...CORS } });
}
// "Do you agree?" under each report: ✓ true / ✗ not true, one vote per phone; 3 "not true" hide the report.
let rrvOK = false;
async function rrvTable(env) { if (rrvOK) return; await env.DB.prepare('CREATE TABLE IF NOT EXISTS rrv(rid INTEGER NOT NULL, dev TEXT NOT NULL, v INTEGER NOT NULL, PRIMARY KEY(rid, dev))').run(); rrvOK = true; }
async function rrAgree(req, env) {
  const d = await req.json().catch(() => ({})); const id = +d.id, v = d.v === 1 ? 1 : d.v === -1 ? -1 : 0;
  const dk = clip(d.dev, 64).replace(/[^a-f0-9]/g, ''); if (!id || dk.length < 16) return json({ error: 'bad' }, 400);
  await rrvTable(env); const dev = await sha('dev' + dk);
  if (v) await env.DB.prepare('INSERT INTO rrv(rid,dev,v) VALUES(?,?,?) ON CONFLICT(rid,dev) DO UPDATE SET v=excluded.v').bind(id, dev, v).run();
  else await env.DB.prepare('DELETE FROM rrv WHERE rid=? AND dev=?').bind(id, dev).run();
  const no = await env.DB.prepare('SELECT COUNT(*) c FROM rrv WHERE rid=? AND v=-1').bind(id).first('c');
  const yes = await env.DB.prepare('SELECT COUNT(*) c FROM rrv WHERE rid=? AND v=1').bind(id).first('c');
  await env.DB.prepare('UPDATE rr SET flags=?, hidden=CASE WHEN ?>=3 THEN 1 ELSE hidden END WHERE id=?').bind(no, no, id).run();
  return json({ ok: true, yes, no });
}
async function rrFlag(req, env) {
  const d = await req.json().catch(() => ({})); const id = +d.id; if (!id) return json({ error: 'id' }, 400);
  const iph = await ipHash(req, env);
  await env.DB.prepare('INSERT OR IGNORE INTO rrflag(rid,iph) VALUES(?,?)').bind(id, iph).run();
  await env.DB.prepare('UPDATE rr SET flags=(SELECT COUNT(*) FROM rrflag WHERE rid=?), hidden=CASE WHEN (SELECT COUNT(*) FROM rrflag WHERE rid=?)>=3 THEN 1 ELSE hidden END WHERE id=?').bind(id, id, id).run();
  return json({ ok: true });
}
async function rrDelete(req, env) {
  const d = await req.json().catch(() => ({})); const key = clip(d.key, 64).replace(/[^a-f0-9]/g, '');
  if (key.length < 16) return json({ error: 'key' }, 400);
  await env.DB.prepare('DELETE FROM rr WHERE key=?').bind(key).run(); return json({ ok: true });
}

async function admin(req, url, env) {
  if (!same(req.headers.get('X-Admin') || '', env.ADMIN_KEY || '')) return json({ error: 'no' }, 401);
  if (url.pathname === '/api/admin/list') {
    const show = url.searchParams.get('show') || 'open';
    const q = await env.DB.prepare(`SELECT id,at,topic,text,email,region,lang,ver,ctx,reply,reply_at,done FROM fb ${show === 'all' ? '' : 'WHERE done=0'} ORDER BY id DESC LIMIT 300`).all();
    return json({ items: q.results || [] });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/reply') {
    const d = await req.json(); const reply = clip(d.reply, 4000);
    await env.DB.prepare('UPDATE fb SET reply=?, reply_at=? WHERE id=?').bind(reply || null, reply ? Date.now() : null, +d.id).run();
    return json({ ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/done') {
    const d = await req.json(); await env.DB.prepare('UPDATE fb SET done=? WHERE id=?').bind(d.done ? 1 : 0, +d.id).run(); return json({ ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/delete') {
    const d = await req.json(); await env.DB.prepare('DELETE FROM fb WHERE id=?').bind(+d.id).run(); return json({ ok: true });
  }
  if (url.pathname === '/api/admin/rr') {
    const q = await env.DB.prepare('SELECT id,spot,at,surf,vote,lang,flags,hidden FROM rr ORDER BY id DESC LIMIT 300').all();
    return json({ items: q.results || [] });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/rrdel') {
    const d = await req.json(); await env.DB.prepare('DELETE FROM rr WHERE id=?').bind(+d.id).run(); return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

const ADMIN_HTML = `<!DOCTYPE html><html lang="bg"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>12 SledRadar – писма</title><style>
body{font:15px/1.45 -apple-system,system-ui,sans-serif;margin:0;background:#eef6fd;color:#0B1B2B}header{background:#1B86E8;color:#fff;padding:14px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header b{font-size:18px;flex:1}button,select{font:inherit;border:0;border-radius:10px;padding:8px 12px;cursor:pointer}main{max-width:760px;margin:0 auto;padding:12px}
.c{background:#fff;border-radius:14px;padding:14px;margin:0 0 12px;box-shadow:0 1px 4px rgba(0,0,0,.08)}.c.done{opacity:.55}.m{font-size:12px;color:#557}.t{white-space:pre-wrap;margin:8px 0}
.tp{display:inline-block;background:#e3f1fd;border-radius:8px;padding:1px 8px;font-size:12px;font-weight:700;margin-right:6px}textarea{width:100%;box-sizing:border-box;min-height:70px;border:1px solid #cfe0ef;border-radius:10px;padding:8px;font:inherit}
.row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}.ok{background:#1a8a4a;color:#fff}.g{background:#e7eef5}.rep{background:#f1f8ee;border-radius:10px;padding:8px;margin-top:8px;white-space:pre-wrap}
#login{max-width:340px;margin:60px auto}#login input{width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #cfe0ef;font:inherit;margin:8px 0}</style></head><body>
<div id="login" class="c"><b>12 SledRadar – писма</b><p>Въведи паролата си:</p><input id="pw" type="password" autocomplete="current-password"><button class="ok" id="go">Влез</button><p id="err" style="color:#c62828"></p></div>
<div id="app" hidden><header><b>💡 Писма от хората</b><select id="show"><option value="open">Неотметнати</option><option value="all">Всички</option><option value="rr">🛷 Сигнали от карачи</option></select><button class="g" id="ref">↻</button><button class="g" id="out">Изход</button></header><main id="list"></main></div>
<script>
const T={area:'📍 Моят район',idea:'✨ Идея',easier:'👍 По-удобно',bug:'🐞 Не работи',other:'💬 Друго'};
let K=sessionStorage.getItem('k')||'';const $=s=>document.querySelector(s);const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(p,b){const r=await fetch(p,{method:b?'POST':'GET',headers:{'X-Admin':K,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(r.status===401)throw 401;return r.json()}
async function load(){let d;const RR=$('#show').value==='rr';try{d=await api(RR?'/api/admin/rr':'/api/admin/list?show='+$('#show').value)}catch(e){$('#app').hidden=true;$('#login').hidden=false;$('#err').textContent=e===401?'Грешна парола':'Няма връзка';return}
 $('#login').hidden=true;$('#app').hidden=false;sessionStorage.setItem('k',K);
 if(RR){$('#list').innerHTML=d.items.length?d.items.map(x=>'<div class="c'+(x.hidden?' done':'')+'"><span class="tp">'+esc(x.spot)+'</span><span class="m">#'+x.id+' · '+new Date(x.at).toLocaleString('bg')+' · '+esc(x.lang)+' · сигнали за грешка: '+x.flags+(x.hidden?' (скрит)':'')+'</span><div class="t">'+esc(x.surf)+' · '+(x.vote>0?'👍':x.vote<0?'👎':'👌')+'</div><div class="row"><button data-rx="'+x.id+'">🗑 Изтрий</button></div></div>').join(''):'<p>Няма сигнали.</p>';return}
 $('#list').innerHTML=d.items.length?d.items.map(x=>'<div class="c'+(x.done?' done':'')+'" id="m'+x.id+'"><span class="tp">'+(T[x.topic]||x.topic)+'</span><span class="m">#'+x.id+' · '+new Date(x.at).toLocaleString('bg')+' · '+esc(x.region)+' · '+esc(x.lang)+' · v'+esc(x.ver)+(x.email?' · ✉️ <a href="mailto:'+esc(x.email)+'">'+esc(x.email)+'</a>':'')+'</span>'+(x.ctx?'<div class="m">'+esc(x.ctx)+'</div>':'')+'<div class="t">'+esc(x.text)+'</div>'+(x.reply?'<div class="rep"><b>Твоят отговор:</b> '+esc(x.reply)+'</div>':'')+'<textarea placeholder="Отговор (на езика на човека). Той ще го види в приложението.">'+esc(x.reply||'')+'</textarea><div class="row"><button class="ok" data-r="'+x.id+'">Изпрати отговор</button><button class="g" data-d="'+x.id+'" data-v="'+(x.done?0:1)+'">'+(x.done?'Върни':'✓ Готово')+'</button><button data-x="'+x.id+'">🗑 Изтрий</button></div></div>').join(''):'<p>Няма писма.</p>';
 if(location.hash){const e=document.getElementById('m'+location.hash.slice(1));e&&e.scrollIntoView()}}
$('#go').onclick=()=>{K=$('#pw').value;load()};$('#pw').onkeydown=e=>{if(e.key==='Enter')$('#go').click()};$('#ref').onclick=load;$('#show').onchange=load;$('#out').onclick=()=>{sessionStorage.removeItem('k');K='';location.reload()};
$('#list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.r){const t=b.closest('.c').querySelector('textarea').value;await api('/api/admin/reply',{id:+b.dataset.r,reply:t});load()}if(b.dataset.d){await api('/api/admin/done',{id:+b.dataset.d,done:+b.dataset.v});load()}if(b.dataset.rx){await api('/api/admin/rrdel',{id:+b.dataset.rx});load()}if(b.dataset.x){if(!confirm('Да изтрия ли съобщение #'+b.dataset.x+' завинаги?'))return;await api('/api/admin/delete',{id:+b.dataset.x});load()}};
if(K)load();
</script></body></html>`;

// Cleanup on every request (no cron needed): forget IP fingerprints older than a day, delete messages older than 12 months.
async function cleanup(env) {
  try {
    await env.DB.prepare('UPDATE fb SET iph=NULL WHERE iph IS NOT NULL AND at<?').bind(Date.now() - 864e5).run();
    await env.DB.prepare('DELETE FROM fb WHERE at<?').bind(Date.now() - 365 * 864e5).run();
    await env.DB.prepare('DELETE FROM rr WHERE at<?').bind(Date.now() - 7 * 864e5).run();
    await env.DB.prepare('UPDATE rr SET iph=NULL WHERE iph IS NOT NULL AND at<?').bind(Date.now() - 864e5).run();
    await env.DB.prepare('DELETE FROM rrflag WHERE rid NOT IN (SELECT id FROM rr)').run();
    await rrvTable(env); await env.DB.prepare('DELETE FROM rrv WHERE rid NOT IN (SELECT id FROM rr)').run();
  } catch (e) { console.log('cleanup', e.message); }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname.startsWith('/api/')) ctx.waitUntil(cleanup(env));
    try {
      if (req.method === 'POST' && url.pathname === '/api/fb') return await newMsg(req, env, ctx);
      if (req.method === 'GET' && url.pathname === '/api/fb/replies') return await replies(url, env);
      if (req.method === 'POST' && url.pathname === '/api/rr') return await rrNew(req, env);
      if (req.method === 'GET' && url.pathname === '/api/rr') return await rrList(url, env);
      if (req.method === 'GET' && url.pathname === '/api/rr/counts') return await rrCounts(env);
      if (req.method === 'POST' && url.pathname === '/api/rr/flag') return await rrFlag(req, env);
      if (req.method === 'POST' && url.pathname === '/api/rr/agree') return await rrAgree(req, env);
      if (req.method === 'POST' && url.pathname === '/api/rr/delete') return await rrDelete(req, env);
      if (url.pathname.startsWith('/api/admin/')) return await admin(req, url, env);
      if (url.pathname === '/admin') return new Response(ADMIN_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store' } });
      if (url.pathname === '/') return new Response('12 SledRadar API', { headers: CORS });
      return json({ error: 'not found' }, 404);
    } catch (e) { console.log(e.stack); return json({ error: 'server' }, 500); }
  },
};
