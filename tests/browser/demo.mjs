// Checks npm run demo: the whole app with the sample mill, no database. Needs npm run demo in another window.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const APP = process.env.APP_URL || 'http://localhost:4174/';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  for (const width of [390, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta', acceptDownloads: true });
    await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
    await ctx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: {} }));
    const p = await ctx.newPage();
    const errors = [], csp = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.exposeFunction('__csp', (v) => csp.push(v));
    await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__csp(`${e.violatedDirective} ${e.blockedURI}`)));
    await p.goto(APP);
    const books = width < 1000 ? '#p-books' : '#wm';
    const openBooks = async () => {
      if (width < 1000) { await p.click('[data-tab=more]'); await p.click('#p-more [data-go=books]'); } else await p.keyboard.press('k');
      await p.waitForSelector(`${books} form[data-form=expense]`);
    };
    await p.waitForSelector(width < 1000 ? '#p-home h1' : '#wm h1', { timeout: 30000 });
    assert.match(await p.locator('body').innerText(), /Indramayu/);
    await openBooks();
    await p.fill(`${books} form[data-form=expense] [name=amount_rp]`, '123000');
    await p.fill(`${books} form[data-form=expense] [name=note]`, 'Coba demo');
    await p.click(`${books} form[data-form=expense] button[type=submit]`);
    await p.waitForSelector(`${books} >> text=Coba demo`);
    await p.reload(); // what someone records in the demo is still there afterwards
    await p.waitForSelector(width < 1000 ? '#p-home h1' : '#wm h1', { timeout: 30000 });
    await openBooks();
    await p.waitForSelector(`${books} >> text=Coba demo`);
    assert.deepEqual(errors, []);
    assert.deepEqual(csp, [], 'the safety rules blocked something the demo needs');
    console.log(`ok - ${width}px: the demo opens signed in, saves a record and keeps it`);
    await ctx.close();
  }
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
