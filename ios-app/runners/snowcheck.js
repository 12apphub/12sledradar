// 12 SledRadar – background snow check for the iPhone app (Capacitor Background Runner).
// The app sends its alert settings with the 'saveSettings' event; iOS runs 'snowCheck' a few times a day.
addEventListener('saveSettings', (resolve, reject, args) => {
  try {
    CapacitorKV.set('settings', JSON.stringify(args && args.settings ? args.settings : null));
    resolve();
  } catch (e) { reject(e); }
});

addEventListener('snowCheck', async (resolve, reject) => {
  try {
    const raw = CapacitorKV.get('settings');
    const cfg = raw && raw.value ? JSON.parse(raw.value) : null;
    if (!cfg || !cfg.on) return resolve();
    await nightCheck(cfg);
    if (!cfg.spots || !cfg.spots.length) return resolve();
    const spots = cfg.spots.slice(0, 40);
    const q = 'latitude=' + spots.map(s => s.lat).join(',') + '&longitude=' + spots.map(s => s.lon).join(',') +
      '&elevation=' + spots.map(s => s.el).join(',') + '&daily=snowfall_sum&forecast_days=3&timezone=auto';
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (!res.ok) return resolve();
    let js = await res.json();
    if (!Array.isArray(js)) js = [js];
    const en = cfg.lang === 'en';
    const hits = [];
    js.forEach((d, k) => {
      const snow = ((d.daily && d.daily.snowfall_sum) || []).reduce((s, v) => s + (v || 0), 0);
      if (snow >= cfg.A.snow) hits.push({ id: spots[k].id, n: String(spots[k].n).split(' – ')[0], v: Math.round(snow) });
    });
    if (!hits.length) return resolve();
    const day = new Date().toISOString().slice(0, 10);
    const key = day + hits.map(h => h.id + h.v).join('|');
    const last = CapacitorKV.get('lastkey');
    if (last && last.value === key) return resolve();
    CapacitorKV.set('lastkey', key);
    const body = hits.slice(0, 4).map(h => h.n + ': ' + (cfg.tsnow ? cfg.tsnow.split('{v}').join(String(h.v)) : (en ? h.v + ' cm of new snow within 3 days' : h.v + ' см нов сняг до 3 дни'))).join('\n');
    CapacitorNotifications.schedule([{ id: Math.floor(Date.now() / 1000) % 2000000000, title: cfg.app || '12 SledRadar', body }]);
    resolve();
  } catch (e) { reject(e); }
});

// "Snow tonight": favourites only. From 14:00 local time, sum the hourly snowfall from 18:00 today to 08:00 tomorrow;
// 10 cm or more sends one evening notification per day.
async function nightCheck(cfg) {
  try {
    if (!cfg.A || cfg.A.night === false || !cfg.favs || !cfg.favs.length || !cfg.tnight) return;
    const sp = cfg.favs.slice(0, 20);
    const q = 'latitude=' + sp.map(s => s.lat).join(',') + '&longitude=' + sp.map(s => s.lon).join(',') +
      '&elevation=' + sp.map(s => s.el).join(',') + '&hourly=snowfall&forecast_days=2&timezone=auto';
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (!res.ok) return;
    let js = await res.json();
    if (!Array.isArray(js)) js = [js];
    const hits = [];
    let day = '';
    js.forEach((d, k) => {
      const off = d.utc_offset_seconds || 0;
      const now = new Date(Date.now() + off * 1000);
      if (now.getUTCHours() < 14) return;
      const t0 = now.toISOString().slice(0, 10), nowS = now.toISOString().slice(0, 13) + ':00';
      const t1 = new Date(Date.parse(t0 + 'T00:00Z') + 864e5).toISOString().slice(0, 10);
      const a = nowS > t0 + 'T18:00' ? nowS : t0 + 'T18:00', b = t1 + 'T08:00';
      const h = d.hourly || {};
      let v = 0;
      (h.time || []).forEach((x, i) => { if (x >= a && x < b) v += (h.snowfall && h.snowfall[i]) || 0; });
      day = t0;
      if (v >= 10) hits.push({ n: String(sp[k].n).split(' – ')[0], v: cfg.imp ? Math.round(v / 2.54) : Math.round(v) });
    });
    if (!hits.length) return;
    const last = CapacitorKV.get('nightkey');
    if (last && last.value === day) return;
    CapacitorKV.set('nightkey', day);
    const body = hits.slice(0, 4).map(x => x.n + ': ' + cfg.tnight.split('{v}').join(x.v + ' ' + (cfg.cmu || 'cm'))).join('\n');
    CapacitorNotifications.schedule([{ id: Math.floor(Date.now() / 1000) % 2000000000 + 1, title: cfg.app || '12 SledRadar', body }]);
  } catch (e) {}
}
