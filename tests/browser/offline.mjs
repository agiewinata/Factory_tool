// Checks that the installed app opens with no signal and still shows the last numbers.
// Needs the local database, then: npm run build && npm run preview, and in another window
// APP_URL=http://localhost:4173/ npm run test:offline
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const APP = process.env.APP_URL || 'http://localhost:4173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // A confirmed person, made straight in the local test database.
  const st = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  const H = { apikey: st.SERVICE_ROLE_KEY, Authorization: `Bearer ${st.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
  const email = `offline-${Date.now()}@test.local`;
  assert.ok((await fetch(`${st.API_URL}/auth/v1/admin/users`, { method: 'POST', headers: H, body: JSON.stringify({ email, password: 'test-password-123', email_confirm: true }) })).ok);
  assert.ok((await fetch(`${st.API_URL}/rest/v1/app_settings?id=eq.true`, { method: 'PATCH', headers: H, body: JSON.stringify({ anyone_can_create_company: true }) })).ok);
  const csp = [];
  await p.exposeFunction('__csp', (v) => csp.push(v));
  await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__csp(`${e.violatedDirective} ${e.blockedURI}`)));
  await p.goto(APP);
  await p.fill('input[name=email]', email);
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
  assert.deepEqual(csp, [], 'the safety rules of the built app blocked something the app needs');
  console.log('ok - the built app runs under its safety rules with nothing blocked');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
