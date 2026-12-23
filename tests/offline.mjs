// Checks that the installed app opens with no signal and still shows the last numbers.
// Needs the local database, then: npm run build && npm run preview, and in another window
// APP_URL=http://localhost:4173/ npm run test:offline
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const APP = process.env.APP_URL || 'http://localhost:4173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(APP);
  await p.click('[data-authmode]');
  await p.fill('input[name=email]', `offline-${Date.now()}@test.local`);
  await p.fill('input[name=password]', 'test-password-123');
  await p.click('form[data-form=auth] button[type=submit]');
  await p.fill('input[name=org]', 'PB Offline');
  await p.fill('input[name=mill]', 'Sawah');
  await p.click('form[data-form=org] button[type=submit]');
  await p.waitForSelector('#p-home h1.ttl');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(1500);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector('#p-home h1.ttl', { timeout: 15000 });
  assert.match(await p.locator('#p-home').innerText(), /Sawah/);
  console.log('ok - opens with no signal and shows the saved mill');
  assert.deepEqual(errors, []);
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
