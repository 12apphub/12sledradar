// App Store screenshots for version 1.1 (USA, Canada, Europe, offline maps). iPhone 6.9": 1320x2868.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const URL = process.env.APP_URL || 'http://localhost:8080/';
const out = process.env.OUT || 'shots-world';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
async function scene(name, { lang = 'en', region = 'us', geo, locale = 'en-US', tz = 'America/Chicago', ls = {}, fresh = false }, fn) {
  const ctx = await browser.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale, timezoneId: tz, userAgent: UA, geolocation: geo, permissions: geo ? ['geolocation'] : [], serviceWorkers: 'block' });
  if (!fresh) await ctx.addInitScript(({ lang, region, ls }) => { try {
    localStorage.setItem('sr_lang', JSON.stringify(lang)); localStorage.setItem('sr_lang_set', 'true');
    localStorage.setItem('sr_region', JSON.stringify(region)); localStorage.setItem('sr_onb', 'true');
    for (const k in ls) localStorage.setItem('sr_' + k, JSON.stringify(ls[k])); } catch (e) {} }, { lang, region, ls });
  await new Promise(r => setTimeout(r, 15000));
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('pageerror', name, e.message));
  const snap = async (n, wait = 1800) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}-${n}.png` }); console.log('shot', name, n); };
  const ready = async () => { for (let i = 0; i < 3; i++) { const ok = await page.waitForFunction(() => window.SR && Object.keys(window.SR.DATA).length > 3, null, { timeout: 40000 }).then(() => true).catch(() => false); if (ok) return; console.log('data wait timeout, retry', name); await page.waitForTimeout(30000); await page.reload(); } };
  try { await fn(page, snap, ready); } catch (e) { console.log('scene failed', name, e.message); }
  await ctx.close();
}
const top = page => page.evaluate(() => { try { return window.SR.scored()[0].s.id; } catch (e) { return null; } });

await scene('a-picker', { fresh: true, locale: 'en-US' }, async (page, snap) => { await page.goto(URL); await snap('1'); });

await scene('b-us', { region: 'us', geo: { latitude: 44.98, longitude: -93.27 } }, async (page, snap, ready) => {
  await page.goto(URL + '#radar'); await ready(); await snap('1-radar');
  const id = await top(page); if (id) { await page.evaluate(id => window.SR.show(id), id); await snap('2-spot');
    await page.evaluate(() => window.scrollBy(0, 700)); await snap('3-spot-chart'); }
  await page.goto(URL + '#map'); await ready(); await snap('4-map', 4000);
  await page.goto(URL + '#koga'); await snap('5-when');
  await page.goto(URL + '#sravni'); await snap('6-compare');
});

await scene('c-ca-fr', { lang: 'fr', region: 'ca', locale: 'fr-CA', tz: 'America/Toronto', geo: { latitude: 45.50, longitude: -73.57 } }, async (page, snap, ready) => {
  await page.goto(URL + '#radar'); await ready(); await snap('1-radar');
  const id = await top(page); if (id) { await page.evaluate(id => window.SR.show(id), id); await snap('2-spot'); }
});

await scene('d-ca-en', { region: 'ca', locale: 'en-CA', tz: 'America/Edmonton', geo: { latitude: 51.05, longitude: -114.07 } }, async (page, snap, ready) => {
  await page.goto(URL + '#radar'); await ready(); await snap('1-radar');
  await page.goto(URL + '#map'); await ready(); await snap('2-map', 4000);
});

await scene('e-offline', { region: 'us', geo: { latitude: 44.47, longitude: -73.2 } }, async (page, snap, ready) => {
  await page.goto(URL + '#more'); await ready();
  await page.click('#offbtn'); await snap('1-list', 3000);
  await page.evaluate(async () => { const ix = await window.SR.offFetchIdx(); const p = ix.regions.find(r => r.id === 'us-vt'); await window.SR.offGet(p); });
  await page.waitForFunction(() => window.SR.offPacks['us-vt'] && window.SR.offPacks['us-vt'].done, null, { timeout: 180000 });
  await snap('2-list-done', 800);
  await page.evaluate(() => document.querySelector('[data-off-x]')?.click());
  await page.goto(URL + '#map'); await ready();
  await page.context().setOffline(true);
  await page.evaluate(() => { const m = window.SR.map; m.eachLayer(l => { if (l._url || l.getMaplibreMap) m.removeLayer(l); }); window.SR.OFFL.addTo(m); });
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.SR.map.setView([44.42, -72.9], 11));
  await snap('3-map-offline', 6000);
  await page.evaluate(() => window.SR.map.setView([44.48, -73.2], 13));
  await snap('4-map-offline-town', 6000);
});

await scene('f-se', { region: 'eu', locale: 'sv-SE', lang: 'sv', tz: 'Europe/Stockholm', ls: { cty: 'SE' }, geo: { latitude: 63.83, longitude: 20.26 } }, async (page, snap, ready) => {
  await page.goto(URL + '#radar'); await ready(); await snap('1-radar');
});

const mod3d = (name, opt, center2d, z2d, cam) => scene(name, opt, async (page, snap, ready) => {
  await page.goto(URL + '#map'); await ready(); await page.waitForTimeout(3000);
  await page.evaluate(([c, z]) => window.SR.map.setView(c, z), [center2d, z2d]); await snap('1-map-modern', 9000);
  await page.click('#v3d'); await page.waitForTimeout(2000);
  await page.evaluate(c => window.SR.v3d.jumpTo(c), cam);
  await page.waitForFunction(() => window.SR.v3d && window.SR.v3d.loaded() && window.SR.v3d.areTilesLoaded(), null, { timeout: 60000 }).catch(() => {});
  await snap('2-3d', 8000);
});
await mod3d('g-3d-us', { region: 'us', geo: { latitude: 43.6, longitude: -110.5 } }, [43.76, -110.07], 12, { center: [-110.07, 43.74], zoom: 11.6, pitch: 66, bearing: -25 });
await mod3d('h-3d-ca', { region: 'ca', locale: 'en-CA', tz: 'America/Vancouver', geo: { latitude: 51.0, longitude: -118.2 } }, [51.03, -118.15], 11, { center: [-118.12, 51.05], zoom: 11.4, pitch: 70, bearing: 35 });

await scene('i-world', { region: 'us', geo: { latitude: 44.47, longitude: -73.2 } }, async (page, snap, ready) => {
  await page.goto(URL + '#map'); await ready(); await page.waitForTimeout(3000);
  await page.evaluate(() => window.SR.map.setView([52, -38], 2)); await snap('1-all-spots', 9000);
  const id = await page.evaluate(() => Object.entries(window.SR.markers).find(([k, m]) => m._oth && /Kittelfj|Rovaniemi|Kilpis/i.test(m.getTooltip().getContent()))?.[0]);
  if (id) { await page.evaluate(id => window.SR.showOther(id), id); await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('.othnote')?.scrollIntoView({ block: 'start' })); await page.evaluate(() => window.scrollBy(0, -150)); await snap('2-other-spot'); }
});

await scene('j-feedback', { region: 'us', geo: { latitude: 44.47, longitude: -73.2 } }, async (page, snap, ready) => {
  await page.goto(URL + '#more'); await ready();
  await page.evaluate(() => document.querySelector('#fbbtn')?.scrollIntoView({ block: 'center' })); await snap('1-card');
  await page.click('#fbbtn'); await page.waitForTimeout(500);
  await page.click('[data-fbt="area"]'); await page.fill('#fbtext', 'Please add the Tug Hill east trails near Lowville, NY. Great snow there every January!');
  await snap('2-form');
});

await scene('k-eu-en', { region: 'eu', locale: 'en-GB', lang: 'en', tz: 'Europe/Stockholm', ls: { cty: 'SE' }, geo: { latitude: 63.83, longitude: 20.26 } }, async (page, snap, ready) => {
  await page.goto(URL + '#radar'); await ready(); await snap('1-radar');
  const id = await top(page); if (id) { await page.evaluate(id => window.SR.show(id), id); await snap('2-spot'); }
});

const demoRoute = (() => { const pts = []; const t0 = Math.round(Date.now() / 1000) - 3 * 3600;
  for (let i = 0; i < 360; i++) { const a = i / 360 * Math.PI * 2; pts.push([+(44.812 + 0.03 * Math.sin(a) + 0.004 * Math.sin(a * 7)).toFixed(6), +(-71.885 + 0.05 * (1 - Math.cos(a)) + 0.005 * Math.cos(a * 5)).toFixed(6), Math.round(380 + 120 * Math.sin(a * 3) + 60 * Math.sin(a * 1.7)), t0 + i * 25]); }
  return [{ name: 'Island Pond loop', pts, date: new Date().toLocaleDateString('sv-SE'), ts: Date.now() - 3 * 3600e3 }]; })();
await scene('l-menus', { region: 'us', geo: { latitude: 44.47, longitude: -73.2 }, ls: { routes: demoRoute } }, async (page, snap, ready) => {
  await page.goto(URL + '#routes'); await ready(); await page.click('[data-st="0"]'); await snap('1-routes');
  await page.goto(URL + '#more'); await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelector('.safety').scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }); await snap('2-safety');
});

await browser.close();
