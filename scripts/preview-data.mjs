// Makes preview/preview-data.json: the sample mill as the app saves it on a phone, for the stand-alone
// preview (npm run build:preview). Needs the local database and the app running (npm run db:start, npm run dev).
// Run: CHROME_PATH=... node scripts/preview-data.mjs
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const APP = process.env.APP_URL || 'http://localhost:5173/';
const st = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const admin = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
await admin.from('app_settings').update({ anyone_can_create_company: true }).eq('id', true);
const email = `preview-${Date.now()}@test.local`, PW = 'preview-password-123';
const { data: made, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true });
if (error) throw error;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  await ctx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: {} }));
  const p = await ctx.newPage();
  await p.goto(APP + '#web');
  await p.fill('input[name=email]', email);
  await p.fill('input[name=password]', PW);
  await p.click('form[data-form=auth] button[type=submit]');
  await p.click('[data-demo]');
  await p.waitForSelector('#wm h1', { timeout: 120000 });
  await p.waitForTimeout(3000);
  const got = await p.evaluate(() => {
    const org = JSON.parse(localStorage.getItem('giling:org'));
    return { org, data: localStorage.getItem('giling:data:' + org), me: localStorage.getItem('giling:me') };
  });
  // The sample owner gets a made-up address, so no test address ends up in the preview.
  const anon = (s) => s.split(email).join('pemilik@contoh.id');
  const me = JSON.parse(anon(got.me));
  me.userId = made.user.id;
  const data = JSON.parse(anon(got.data));
  const out = { version: new Date().toISOString(), at: new Date().toISOString(), orgId: got.org, userId: made.user.id, me, data };
  writeFileSync('preview/preview-data.json', JSON.stringify(out));
  console.log('preview/preview-data.json:', (JSON.stringify(out).length / 1024).toFixed(0), 'KB,', data.buys.length, 'purchases');
} finally { await browser.close(); }
