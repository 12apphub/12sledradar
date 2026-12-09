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
    if (!cfg || !cfg.on || !cfg.spots || !cfg.spots.length) return resolve();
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
    const body = hits.slice(0, 4).map(h => h.n + ': ' + (en ? h.v + ' cm of new snow within 3 days' : h.v + ' см нов сняг до 3 дни')).join('\n');
    CapacitorNotifications.schedule([{ id: Math.floor(Date.now() / 1000) % 2000000000, title: cfg.app || '12 SledRadar', body }]);
    resolve();
  } catch (e) { reject(e); }
});
