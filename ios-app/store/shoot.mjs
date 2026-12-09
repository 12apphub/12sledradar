// Takes App Store screenshots (iPhone 6.9": 1320x2868) of the live app, BG and EN.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const URL = process.env.APP_URL || 'https://12apphub.com/12sledradar/';
const out = process.env.OUT || 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const lang of ['bg', 'en']) {
  const ctx = await browser.newContext({
    viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale: lang === 'bg' ? 'bg-BG' : 'en-GB', timezoneId: 'Europe/Sofia',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  await ctx.addInitScript(l => { try { localStorage.setItem('sr_lang', JSON.stringify(l)); } catch (e) {} }, lang);
  const page = await ctx.newPage();
  const snap = async name => { await page.waitForTimeout(1800); await page.screenshot({ path: `${out}/${lang}-${name}.png` }); console.log('shot', lang, name); };
  await page.goto(URL + '#radar', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof DATA !== 'undefined' && Object.keys(DATA).length > 5, null, { timeout: 60000 }).catch(() => console.log('data wait timeout'));
  await snap('1-radar');
  const top = await page.evaluate(() => { try { return scored().filter(x => x.s ? true : true).map(x => x.s?.id || x.id)[0]; } catch (e) { return null; } });
  console.log('top spot', top);
  await page.goto(URL + '#map'); await snap('2-map');
  if (top) {
    await page.evaluate(id => { try { show(id); } catch (e) {} }, top);
    await snap('3-spot');
    await page.evaluate(() => window.scrollBy(0, 700)); await snap('4-spot-chart');
    await page.evaluate(() => window.scrollBy(0, 900)); await snap('5-spot-more');
  }
  for (const v of ['koga', 'sravni', 'more', 'list', 'alerts']) { await page.goto(URL + '#' + v); await snap('6-' + v); }
  await ctx.close();
}
await browser.close();
