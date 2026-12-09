// Review shots on a narrow phone (360x780) in BG and EN, incl. new screens. Not for the store.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const URL = process.env.APP_URL || 'http://localhost:8080/';
const out = process.env.OUT || 'review';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const now = Math.round(Date.now() / 1000);
const fake = []; for (let i = 0; i < 400; i++) fake.push([41.60 + i * 0.00012, 24.70 + Math.sin(i / 40) * 0.002, 1500 + Math.round(120 * Math.sin(i / 90)), now - 4000 + i * 3]);
for (const lang of ['bg', 'en']) {
  for (const onb of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang === 'bg' ? 'bg-BG' : 'en-GB', timezoneId: 'Europe/Sofia' });
    await ctx.addInitScript(([l, onb, fake]) => {
      try {
        localStorage.setItem('sr_lang', JSON.stringify(l));
        if (!onb) { localStorage.setItem('sr_onb', 'true'); localStorage.setItem('sr_routes', JSON.stringify([{ auto: true, ts: Date.now() - 3600e3, pts: fake, date: '2026-12-09' }, { name: 'Old GPX', pts: fake.map(p => p.slice(0, 3)), date: '2026-01-02' }])); }
      } catch (e) {}
    }, [lang, onb, fake]);
    const page = await ctx.newPage();
    page.on('pageerror', e => console.log('PAGEERROR', lang, e.message));
    const snap = async n => { await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/${lang}-${n}.png`, fullPage: n.includes('full') }); console.log('shot', lang, n); };
    await page.goto(URL + '#radar', { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForFunction(() => window.SR && Object.keys(window.SR.DATA).length > 5, null, { timeout: 60000 }).catch(() => console.log('data wait timeout'));
    if (onb) {
      await snap('onb-1'); await page.click('#onbn'); await snap('onb-2'); await page.click('#onbs'); await snap('onb-3'); await ctx.close(); continue;
    }
    await snap('radar');
    await page.goto(URL + '#routes'); await page.click('button[data-st="0"]'); await page.click('button[data-st="1"]'); await snap('routes-full');
    await page.goto(URL + '#more'); await snap('more-full');
    await page.goto(URL + '#routes'); await page.evaluate(() => { const rec = window.SR.rec; rec.on = true; rec.pts = JSON.parse(localStorage.getItem('sr_routes'))[0].pts.slice(0, 200).map((p, i, a) => [p[0], p[1], p[2], Math.round(Date.now() / 1000) - (a.length - i) * 3]); window.SR.recLive(); });
    await snap('rec-live');
    for (const v of ['map', 'koga', 'sravni', 'alerts', 'list']) { await page.goto(URL + '#' + v); await snap(v); }
    await ctx.close();
  }
}
// Foldable iPhone Duo (7.6" open, 5.4" closed) + split screen: check layout at several sizes.
for (const [w, h, tag] of [[744, 1000, 'open'], [1000, 744, 'open-land'], [372, 1000, 'split'], [340, 740, 'closed'], [740, 340, 'closed-land']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'bg-BG', timezoneId: 'Europe/Sofia' });
  await ctx.addInitScript(f => { localStorage.setItem('sr_lang', '"bg"'); localStorage.setItem('sr_onb', 'true'); localStorage.setItem('sr_routes', JSON.stringify([{ auto: true, ts: Date.now() - 3600e3, pts: f, date: '2026-12-09' }])); }, fake);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', tag, e.message));
  await page.goto(URL + '#radar', { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForFunction(() => window.SR && Object.keys(window.SR.DATA).length > 5, null, { timeout: 60000 }).catch(() => console.log('data wait timeout'));
  for (const v of ['radar', 'map', 'sravni', 'routes', 'more']) { await page.goto(URL + '#' + v); await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/fold-${tag}-${v}.png` }); }
  const top = await page.evaluate(() => { try { return window.SR.scored()[0].s.id; } catch (e) { return null; } });
  if (top) { await page.evaluate(id => window.SR.show(id), top); await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/fold-${tag}-spot.png` }); }
  console.log('fold', tag); await ctx.close();
}
await browser.close();
