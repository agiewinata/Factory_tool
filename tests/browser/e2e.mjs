// Clicks through every screen and flow in a real browser, at phone and desktop sizes.
// Needs the local database (npm run db:start) and the app (npm run dev) running.
// Run: npm run test:e2e   (set CHROME_PATH if Playwright's own browser is not installed)
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { totp } from '../totp.js';
import { createClient } from '@supabase/supabase-js';

const APP = process.env.APP_URL || 'http://localhost:5173/';
const SHOTS = 'test-shots';
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36);
const mail = (w) => `${w}-${run}@test.local`;
const PW = 'test-password-123';

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [];
let passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log('ok -', name); } catch (e) { console.log('NOT OK -', name); throw e; }
}
async function newPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  // The test machine cannot reach the weather service, so give it a fixed forecast.
  await ctx.route('https://api.open-meteo.com/**', (r) => {
    const base = new Date(Date.now() + 7 * 3600000);
    const time = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), i)).toISOString().slice(0, 13) + ':00');
    r.fulfill({ json: { hourly: { time, precipitation_probability: time.map((_, i) => (i % 24 >= 15 ? 70 : 10)) } } });
  });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${w}px: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${w}px console: ${m.text()}`); });
  p.on('dialog', (d) => d.accept());
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png` });
const settle = (p) => p.waitForTimeout(1600);
const sheet = (p) => p.locator('.sheet.on');
async function keys(p, str) {
  for (const ch of str) await sheet(p).locator(`[data-key="${ch}"]`).click();
}
async function clearKeys(p) {
  for (let i = 0; i < 8; i++) await sheet(p).locator('[data-key="⌫"]').click();
}
// The local test database catches every email (Mailpit). Finds the newest link of one kind sent to a person.
const MAIL = process.env.MAIL_URL || 'http://127.0.0.1:54324';
async function mailLink(to, type) {
  for (let i = 0; i < 30; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent('to:' + to)}`)).json();
    for (const msg of list.messages || []) {
      const m = await (await fetch(`${MAIL}/api/v1/message/${msg.ID}`)).json();
      const link = (m.Text.match(/https?:\/\/\S+verify\S+/g) || []).map((l) => l.replace(/&amp;/g, '&')).find((l) => l.includes(`type=${type}`));
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no ${type} email for ${to}`);
}
// Signs up, confirms the email from the message (as the real person would), then signs in.
async function signUp(p, who) {
  await p.goto(APP);
  await p.click('[data-authmode=up]');
  await p.fill('input[name=email]', mail(who));
  await p.fill('input[name=password]', PW);
  await p.click('form[data-form=auth] button[type=submit]');
  await p.waitForFunction(() => document.querySelector('#auth-ok')?.textContent);
  const r = await fetch(await mailLink(mail(who), 'signup'), { redirect: 'manual' });
  assert.ok(r.status === 303 || r.status === 302, 'confirm link works');
  await p.fill('input[name=email]', mail(who));
  await p.fill('input[name=password]', PW);
  await p.click('form[data-form=auth] button[type=submit]');
}
// Only the first person or an existing owner may start a company; the tests make several.
const st = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const adm = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const setSwitch = async (on) => {
  const r = await fetch(`${st.API_URL}/rest/v1/app_settings?id=eq.true`, { method: 'PATCH', headers: { apikey: st.SERVICE_ROLE_KEY, Authorization: `Bearer ${st.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ anyone_can_create_company: on }) });
  assert.ok(r.ok, 'switch set');
};
await setSwitch(true);
async function add(p, kind) {
  await p.click('[data-add]');
  await sheet(p).locator(`[data-flow="${kind}"]`).click();
}
const text = (p, sel) => p.locator(sel).first().innerText();

try {
  // ------------------------------------------------ phone, owner, real company
  const p = await newPage(390, 844);
  await step('sign up and see the start screen', async () => {
    await signUp(p, 'owner');
    await p.waitForSelector('form[data-form=org]');
    await shot(p, '01-phone-setup');
  });
  await step('create a company and its first mill', async () => {
    await p.fill('input[name=org]', 'PB Tes');
    await p.fill('input[name=mill]', 'Haurgeulis');
    await p.fill('input[name=cap]', '30');
    await p.click('form[data-form=org] button[type=submit]');
    await p.waitForSelector('#p-home h1.ttl');
    await settle(p);
    await shot(p, '02-phone-home-empty');
    assert.match(await text(p, '#p-home'), /Haurgeulis/);
  });
  await step('record a truck at the gate with a new farmer', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('e 1234 ab');
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak Budi');
    await sheet(p).locator('[data-fwnew]').click();
    await shot(p, '03-phone-truck');
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    assert.match(await sheet(p).innerText(), /E 1234 AB/);
    await sheet(p).locator('[data-close]').click();
    await settle(p);
    assert.match(await text(p, '#p-home'), /1 truk antre/);
  });
  await step('weigh the truck and buy its paddy', async () => {
    await p.click('[data-weigh]');
    await sheet(p).waitFor();
    assert.equal(await sheet(p).locator('[data-who-input]').inputValue(), 'Pak Budi');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '5000');
    assert.equal(await sheet(p).locator('#ro').innerText(), '5.000');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '22,4');
    await sheet(p).locator('[data-nx]').click();
    await clearKeys(p);
    await keys(p, '7600');
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-extra=deduction]').fill('50');
    await shot(p, '04-phone-buy-check');
    assert.match(await sheet(p).innerText(), /Rp37\.620\.000/); // (5000 - 50) x 7600
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
    assert.match(await text(p, '#p-home'), /Tidak ada truk antre/);
    assert.equal(await p.locator('#ph-i').getAttribute('aria-label'), '5,0 t');
  });
  await step('the buy flow refuses a missing farmer and bad moisture', async () => {
    await add(p, 'buy');
    await sheet(p).locator('[data-nx]').click();
    assert.match(await sheet(p).locator('.ferr').innerText(), /Isi nama/);
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak');
    await sheet(p).locator('[data-fw]').first().click();
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '100');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '45');
    await sheet(p).locator('[data-nx]').click();
    assert.match(await sheet(p).locator('.ferr').innerText(), /antara 0 dan 40/);
    await sheet(p).locator('[data-close]').click();
  });
  await step('record a milling result', async () => {
    await add(p, 'mill');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '3000');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '1900');
    assert.match(await sheet(p).innerText(), /63,3%/);
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-extra=head]').fill('84');
    await sheet(p).locator('[data-extra=bran]').fill('250');
    await shot(p, '05-phone-mill-check');
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1200);
  });
  await step('selling more rice than is in stock is refused, then a sale is recorded', async () => {
    await add(p, 'sell');
    await sheet(p).locator('[data-who-input]').pressSequentially('Toko Maju');
    await sheet(p).locator('[data-fwnew]').click();
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '5000');
    await sheet(p).locator('[data-nx]').click();
    assert.match(await sheet(p).locator('.ferr').innerText(), /Stok tidak cukup/);
    await clearKeys(p);
    await keys(p, '1000');
    await sheet(p).locator('[data-nx]').click();
    await clearKeys(p);
    await keys(p, '12900');
    await sheet(p).locator('[data-nx]').click();
    assert.match(await sheet(p).innerText(), /Rp12\.900\.000/);
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
    await shot(p, '06-phone-home-after');
    const home = await text(p, '#p-home');
    assert.match(home, /Untung 7 hari/);
    assert.equal(await p.locator('#ph-r').getAttribute('aria-label'), '1,9');
    assert.notEqual(await p.locator('#ph-p').getAttribute('aria-label'), '–');
  });
  await step('open the mill screen: stock, money per kg, quality, machines', async () => {
    await p.locator('#p-home button.row[data-mill]').first().click();
    await p.waitForSelector('#p-mill h1.mt');
    await settle(p);
    const m = await text(p, '#p-mill');
    assert.match(m, /Gabah\s*2,0 t/); // 4950 - 3000
    assert.match(m, /Beras\s*0,9 t/); // 1900 - 1000
    assert.match(m, /Uang per kg/);
    assert.match(m, /84,0%/);
    assert.match(m, /Pemecah kulit/);
    await shot(p, '07-phone-mill');
    await p.locator('#p-mill').evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await shot(p, '08-phone-mill-bottom');
  });
  await step('delete a purchase from the list', async () => {
    const before = await p.locator('#p-mill [data-hide]').count();
    assert.equal(before, 1);
    await p.locator('#p-mill [data-hide]').first().click();
    await p.waitForTimeout(1500);
    assert.equal(await p.locator('#p-mill [data-hide]').count(), 0);
    assert.match(await text(p, "#p-mill"), /Gabah\s*[-−]3,0 t/); // 0 - 3000
    await p.click('[data-back]');
  });
  await step('buy or wait calculator', async () => {
    await p.click('[data-tab=margin]');
    await p.waitForSelector('#pc-v');
    const v1 = await text(p, '#pc-v');
    await p.locator('#pc-s-paddy').fill('9500');
    await p.locator('#pc-s-paddy').dispatchEvent('input');
    const v2 = await text(p, '#pc-v');
    assert.equal(v2, 'Tunggu.');
    assert.notEqual(v1 + '', '');
    await shot(p, '09-phone-margin');
  });
  await step('alerts list and marking one done', async () => {
    await p.click('[data-tab=alerts]');
    await settle(p);
    const a = await text(p, '#p-alerts');
    assert.match(a, /minus/); // stock went below zero after the delete
    await shot(p, '10-phone-alerts');
    const n = await p.locator('#p-alerts [data-done]').count();
    await p.locator('#p-alerts [data-done]').first().click();
    await settle(p);
    assert.equal(await p.locator('#p-alerts [data-done]').count(), n - 1);
  });
  await step('settings: opening stock, tax, team, mill location', async () => {
    await p.click('[data-tab=more]');
    await p.waitForSelector('form[data-form=adjust]');
    const f = p.locator('form[data-form=adjust]');
    await f.locator('input[name=kg]').fill('10000');
    await f.locator('input[name=note]').fill('Stok awal');
    await f.locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    await p.click('#p-more [data-go=legal]');
    await p.waitForSelector('#p-legal form[data-form=tax]');
    const t = p.locator('form[data-form=tax]');
    await t.locator('select[name=regime]').selectOption('normal');
    await t.locator('input[name=pph25_monthly]').fill('5000000');
    await t.locator('button[type=submit]').click();
    await p.waitForTimeout(1200);
    await p.click('#p-legal [data-back]');
    await p.waitForSelector('form[data-form=member]');
    const m = p.locator('form[data-form=member]');
    await m.locator('input[name=email]').fill(mail('clerk'));
    await m.locator('select[name=role]').selectOption('clerk');
    await m.locator('select[name=mill_id]').selectOption({ index: 1 });
    await m.locator('button[type=submit]').click();
    await p.waitForTimeout(1200);
    assert.match(await text(p, '#p-more'), new RegExp(mail('clerk')));
    const mf = p.locator('form[data-form=mill]').first();
    await mf.locator('input[name=lat]').fill('-6.4');
    await mf.locator('input[name=lon]').fill('107.95');
    await mf.locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    await shot(p, '11-phone-settings');
    await p.click('[data-tab=home]');
    await p.waitForTimeout(800);
    const h = await text(p, '#p-home');
    assert.match(h, /Pajak bulan ini/);
    assert.match(h, /Rp5,0 jt/);
    assert.match(h, /Jemur sampai 15\.00|Kering sepanjang siang|Hujan mungkin/);
    await p.locator('#p-home').evaluate((e) => e.scrollTo(0, 1400));
    await shot(p, '12-phone-home-scrolled');
  });
  await step('no signal: a purchase waits on the phone, then sends itself', async () => {
    await p.context().setOffline(true);
    await p.evaluate(() => dispatchEvent(new Event('offline')));
    await add(p, 'buy');
    await sheet(p).locator('[data-who-input]').pressSequentially('Bu Ani');
    await sheet(p).locator('[data-fwnew]').click();
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '2000');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '20');
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1000);
    const h = await text(p, '#p-home');
    assert.match(h, /2 catatan belum terkirim/);
    assert.match(h, /belum terkirim/);
    await shot(p, '13-phone-offline');
    await p.context().setOffline(false);
    await p.evaluate(() => dispatchEvent(new Event('online')));
    await p.waitForTimeout(2500);
    const h2 = await text(p, '#p-home');
    assert.doesNotMatch(h2, /belum terkirim/);
    assert.match(h2, /Bu Ani/);
  });
  await step('the same records are there after a reload', async () => {
    await p.reload();
    await p.waitForSelector('#p-home h1.ttl');
    await p.waitForTimeout(1200);
    assert.match(await text(p, '#p-home'), /Bu Ani/);
  });
  await step('English', async () => {
    await p.click('#p-home [data-lang=en]');
    await settle(p);
    assert.match(await text(p, '#p-home'), /Profit today/);
    await shot(p, '14-phone-english');
    await p.click('#p-home [data-lang=id]');
  });

  await step('settings being typed are not wiped by the background refresh', async () => {
    await p.click('[data-tab=more]');
    await p.click('#p-more [data-go=legal]');
    await p.waitForSelector('form[data-form=tax]');
    const f = p.locator('form[data-form=tax] input[name=pph21_monthly]');
    await f.fill('1234567');
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForTimeout(2000);
    assert.equal(await p.locator('form[data-form=tax] input[name=pph21_monthly]').inputValue(), '1234567');
    await p.click('#p-legal [data-back]');
    await p.click('[data-tab=home]');
    await settle(p);
  });
  await step('a truck that left can be deleted from the gate list', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('B 9 ZZ');
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
    assert.match(await text(p, '#p-home'), /B 9 ZZ/);
    await p.locator('#p-home .gx').first().click();
    await p.waitForTimeout(1500);
    assert.doesNotMatch(await text(p, '#p-home'), /B 9 ZZ/);
  });
  await step('a sale typed wrongly can be deleted from today\'s list', async () => {
    const sel = '#p-home .tl [data-hide^="sales:"]';
    assert.equal(await p.locator(sel).count(), 1);
    await p.locator(sel).click();
    await p.waitForTimeout(1500);
    assert.equal(await p.locator(sel).count(), 0);
    assert.doesNotMatch(await text(p, '#p-home .tl'), /Toko Maju/);
  });

  await step('a purchase receipt goes to the new farmer\'s WhatsApp number', async () => {
    await add(p, 'buy');
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak Wahyu');
    await sheet(p).locator('[data-fwnew]').click();
    await sheet(p).locator('[data-phone]').fill('0812-3456-7890');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '1200');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '21');
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-nx]').click();
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    const href = await sheet(p).locator('a.wa').getAttribute('href');
    assert.match(href, /^https:\/\/wa\.me\/6281234567890\?text=/);
    const text = decodeURIComponent(href.split('text=')[1]);
    assert.match(text, /Nota pembelian gabah/);
    assert.match(text, /Pak Wahyu/);
    assert.match(text, /Berat bersih: 1\.200 kg/);
    await p.waitForTimeout(900);
    await shot(p, '27-phone-saved-receipt');
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
  });
  await step('payments: what is owed shows on home, and a receipt can be marked paid', async () => {
    const h = await text(p, '#p-home');
    assert.match(h, /Uang belum lunas/);
    await p.click('#p-home [data-go=money]');
    await p.waitForSelector('#p-money h1.ttl');
    await settle(p);
    await shot(p, '28-phone-money');
    const before = await p.locator('#p-money [data-pay^="paddy_purchases:"]').count();
    assert.ok(before >= 2, 'two unpaid purchases');
    assert.match(await text(p, '#p-money'), /Pak Wahyu/);
    await p.locator('#p-money [data-pay^="paddy_purchases:"]').first().click();
    await p.waitForTimeout(1500);
    assert.equal(await p.locator('#p-money [data-pay^="paddy_purchases:"]').count(), before - 1);
    await p.click('#p-money [data-back]');
    await p.waitForSelector('#p-home:not([hidden])');
  });
  await step('history lists records and downloads an Excel file that opens', async () => {
    await p.click('[data-tab=more]');
    await p.click('#p-more [data-go=history]');
    await p.waitForSelector('#p-history h1.ttl');
    await settle(p);
    await shot(p, '29-phone-history');
    const h = await text(p, '#p-history');
    assert.match(h, /Pak Wahyu/);
    assert.match(h, /Lunas/);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#p-history [data-xlsx]')]);
    const file = `${SHOTS}/history.xlsx`;
    await dl.saveAs(file);
    assert.match(dl.suggestedFilename(), /^giling-pembelian-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const out = JSON.parse(execFileSync('python3', ['-c', 'import openpyxl,json,sys;ws=openpyxl.load_workbook(sys.argv[1]).active;print(json.dumps([[c.value for c in r] for r in ws.iter_rows()]))', file]).toString());
    assert.equal(out[0][3], 'Petani');
    assert.ok(out.some((r) => r[3] === 'Pak Wahyu' && r[6] === 1200 && r[9] === 1200 * r[8]));
    await p.click('#p-history [data-hkind=runs]');
    await p.click('#p-history [data-hper=month]');
    await settle(p);
    assert.match(await text(p, '#p-history'), /Rendemen/);
    await p.click('#p-history [data-back]');
    await p.waitForSelector('#p-more:not([hidden])');
    await p.click('[data-tab=home]');
  });

  await step('backup: the owner downloads every record, deleted ones too, as one Excel file', async () => {
    await p.click('[data-tab=more]');
    await p.waitForSelector('#p-more [data-backup]');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#p-more [data-backup]')]);
    const file = `${SHOTS}/backup.xlsx`;
    await dl.saveAs(file);
    assert.match(dl.suggestedFilename(), /^giling-cadangan-pb-tes-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const wb = JSON.parse(execFileSync('python3', ['-c', 'import openpyxl,json,sys;wb=openpyxl.load_workbook(sys.argv[1]);print(json.dumps({ws.title:[[c.value for c in r] for r in ws.iter_rows()] for ws in wb.worksheets}))', file]).toString());
    for (const sh of ['Info', 'organizations', 'mills', 'farmers', 'paddy_purchases', 'milling_runs', 'sales', 'machines', 'memberships']) assert.ok(wb[sh], `sheet ${sh}`);
    const buys = wb.paddy_purchases;
    const col = (name) => buys[0].indexOf(name);
    assert.ok(buys.length > 2, 'purchases are in the backup');
    assert.ok(buys.slice(1).some((r) => r[col('deleted_at')]), 'the deleted purchase is in the backup too');
    assert.ok(wb.farmers.slice(1).some((r) => r.includes('Pak Wahyu')));
    assert.equal(wb.organizations[1][wb.organizations[0].indexOf('name')], 'PB Tes');
  });

  await step('privacy: a farmer\'s phone number and village can be erased, and the notice and guide open', async () => {
    const btn = p.locator('#p-more [data-unpd^="farmers:"]').first();
    await btn.waitFor();
    const n = await p.locator('#p-more [data-unpd]').count();
    await btn.click();
    await p.waitForFunction((k) => document.querySelectorAll('#p-more [data-unpd]').length === k - 1, n);
    assert.match(await text(p, '#p-more'), /Minta izin|Data pribadi/);
    const g = await newPage(390, 844);
    await g.goto(new URL('privasi.html', APP).href);
    assert.match(await g.locator('main').innerText(), /UU No\. 27 Tahun 2022/);
    await g.goto(new URL('panduan.html', APP).href);
    assert.match(await g.locator('main').innerText(), /Tidak ada sinyal/);
    await g.close();
    assert.equal(await p.locator('#p-more a[href="privasi.html"]').count(), 1);
  });

  await step('2-step login: once on, a password alone opens nothing, and the code lets the owner in', async () => {
    await p.waitForSelector('#p-more [data-mfastart]');
    await p.click('#p-more [data-mfastart]');
    await p.waitForSelector('#p-more code.sec-key');
    assert.ok(await p.locator('#p-more img.qr').count());
    const secret = await p.locator('#p-more code.sec-key').innerText();
    await p.fill('form[data-form=mfaon] input[name=code]', totp(secret));
    await p.click('form[data-form=mfaon] button[type=submit]');
    await p.waitForSelector('#p-more [data-mfaoff]');
    await shot(p, '31-two-step-on');
    await p.click('#p-more [data-signout]');
    await p.waitForSelector('form[data-form=auth]');
    await p.fill('input[name=email]', mail('owner'));
    await p.fill('input[name=password]', PW);
    await p.click('form[data-form=auth] button[type=submit]');
    await p.waitForSelector('form[data-form=mfa]');
    assert.equal(await p.locator('#P').isHidden(), true, 'company data shown before the code');
    await shot(p, '32-two-step-code');
    await p.fill('form[data-form=mfa] input[name=code]', '000000');
    await p.click('form[data-form=mfa] button[type=submit]');
    await p.waitForFunction(() => document.querySelector('#A .ferr')?.textContent);
    // a fresh code, from the next 30-second window, as the phone app would show
    await p.waitForTimeout(30000 - (Date.now() % 30000) + 500);
    await p.fill('form[data-form=mfa] input[name=code]', totp(secret));
    await p.click('form[data-form=mfa] button[type=submit]');
    await p.waitForSelector('#p-home h1.ttl', { timeout: 20000 });
    // turn it off again for the steps after this one
    await p.click('[data-tab=more]');
    await p.waitForSelector('#p-more [data-mfaoff]');
    await p.click('#p-more [data-mfaoff]');
    await p.waitForSelector('#p-more [data-mfastart]');
    await p.click('[data-tab=home]');
  });

  // ------------------------------------------------ expenses, advances, orders, daily report, printing
  const books = async (tab) => {
    await p.click('[data-tab=more]');
    await p.click('#p-more [data-go=books]');
    await p.waitForSelector('#p-books h1.ttl');
    if (tab) await p.click(`#p-books [data-book=${tab}]`);
    await p.waitForTimeout(300);
  };
  await step('expenses: recording diesel makes profit use the real milling cost', async () => {
    await books();
    assert.deepEqual(await p.locator('#p-books [data-book]').evaluateAll((els) => els.map((e) => e.dataset.book)), ['exp', 'adv', 'ord']);
    assert.match(await text(p, '#p-books'), /masih memakai biaya giling di Pengaturan/);
    await p.selectOption('form[data-form=expense] select[name=kind]', 'diesel');
    await p.fill('form[data-form=expense] input[name=amount_rp]', '500000');
    await p.fill('form[data-form=expense] input[name=note]', '200 liter');
    await p.click('form[data-form=expense] button[type=submit]');
    await p.waitForFunction(() => /200 liter/.test(document.querySelector('#p-books')?.innerText || ''));
    const b = await text(p, '#p-books');
    assert.match(b, /Solar/);
    assert.match(b, /Rp500\.000/);
    assert.match(b, /biaya giling nyata/);
    await shot(p, '33-phone-expenses');
  });
  await step('advances: lend to a farmer, the next purchase takes it off, and the receipt shows it', async () => {
    await books('adv');
    await p.fill('form[data-form=advance] input[name=farmer]', 'Pak Wahyu');
    await p.fill('form[data-form=advance] input[name=amount_rp]', '1000000');
    await p.click('form[data-form=advance] button[type=submit]');
    await p.waitForFunction(() => /Pak Wahyu[\s\S]*Rp1\.000\.000/.test(document.querySelector('#p-books')?.innerText || ''));
    await shot(p, '34-phone-advances');
    await p.click('#p-books [data-back]');
    await add(p, 'buy');
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak Wahyu');
    await sheet(p).locator('[data-fw]').first().click();
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '100');
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '20');
    await sheet(p).locator('[data-nx]').click();
    await clearKeys(p);
    await keys(p, '7000');
    await sheet(p).locator('[data-nx]').click();
    let sh = await sheet(p).innerText();
    assert.match(sh, /Sisa kasbon[\s\S]*Rp1\.000\.000/);
    assert.match(sh, /Potong kasbon[\s\S]*Rp700\.000/, 'never more than the purchase');
    assert.match(sh, /Dibayar[\s\S]*Rp0/);
    await sheet(p).locator('[data-extra=advance]').fill('200000');
    sh = await sheet(p).innerText();
    assert.match(sh, /Dibayar[\s\S]*Rp500\.000/);
    await shot(p, '35-phone-buy-advance');
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    const href = decodeURIComponent(await sheet(p).locator('[data-receipt] a.wa').getAttribute('href'));
    assert.match(href, /Potong kasbon: Rp200\.000/);
    assert.match(href, /\*Dibayar: Rp500\.000\*/);
    assert.match(href, /Sisa kasbon: Rp800\.000/);
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
    await books('adv');
    assert.match(await text(p, '#p-books'), /Pak Wahyu[\s\S]*Rp800\.000/);
    // paid back in cash: the app asks how much, with the full amount filled in
    await p.click('#p-books [data-repay]');
    assert.equal(await p.inputValue('form[data-form=repay] input[name=amount_rp]'), '800000');
    await p.fill('form[data-form=repay] input[name=amount_rp]', '900000');
    assert.equal(await p.locator('form[data-form=repay] input[name=amount_rp]').evaluate((e) => e.checkValidity()), false, 'more than is owed cannot be sent');
    await p.fill('form[data-form=repay] input[name=amount_rp]', '800000');
    await p.click('form[data-form=repay] button[type=submit]');
    await p.waitForFunction(() => /Tidak ada petani yang masih punya kasbon/.test(document.querySelector('#p-books')?.innerText || ''), null, { timeout: 15000 });
    // and what the farmer is owed for the purchase is only the part not kept back
    await p.click('#p-books [data-back]');
    await p.click('[data-tab=more]');
    await p.click('#p-more [data-go=money]');
    await p.waitForSelector('#p-money h1.ttl');
    assert.match(await text(p, '#p-money'), /Pak Wahyu[\s\S]*Rp500\.000/);
    await p.click('#p-money [data-back]');
  });
  await step('orders: a sale counts against its order, and what is left shows', async () => {
    await books('ord');
    await p.fill('form[data-form=order] input[name=buyer]', 'CV Pesan Dulu');
    await p.fill('form[data-form=order] input[name=kg]', '100');
    await p.fill('form[data-form=order] input[name=price_per_kg]', '12500');
    await p.fill('form[data-form=order] input[name=due_on]', new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));
    await p.click('form[data-form=order] button[type=submit]');
    await p.waitForFunction(() => /CV Pesan Dulu[\s\S]*100 kg/.test(document.querySelector('#p-books')?.innerText || ''));
    assert.match(await text(p, '#p-books'), /hari ini/);
    await p.click('#p-books [data-back]');
    await p.waitForTimeout(800);
    await add(p, 'sell');
    await sheet(p).locator('[data-who-input]').pressSequentially('CV Pesan Dulu');
    await sheet(p).locator('[data-fw]').first().click();
    await sheet(p).locator('[data-nx]').click();
    await keys(p, '40');
    await sheet(p).locator('[data-nx]').click();
    await clearKeys(p);
    await keys(p, '12500');
    await sheet(p).locator('[data-nx]').click();
    assert.ok(await sheet(p).locator('select[data-forder]').count(), 'the order can be picked');
    assert.notEqual(await sheet(p).locator('select[data-forder]').inputValue(), '', 'the open order is picked by itself');
    await sheet(p).locator('[data-save]').click();
    await sheet(p).locator('.okc').waitFor();
    await sheet(p).locator('[data-close]').click();
    await p.waitForTimeout(1500);
    await books('ord');
    let b = await text(p, '#p-books');
    assert.match(b, /CV Pesan Dulu[\s\S]*60 kg/);
    assert.match(b, /40 dari 100 kg terkirim/);
    await shot(p, '36-phone-orders');
    await p.click('#p-books [data-closeorder]');
    await p.waitForFunction(() => /Sudah selesai/.test(document.querySelector('#p-books')?.innerText || ''));
    b = await text(p, '#p-books');
    assert.match(b, /Tidak ada pesanan yang berjalan/);
    await p.click('#p-books [data-back]');
  });
  await step('daily report: today\'s totals go to WhatsApp as one message', async () => {
    await p.click('[data-tab=home]');
    await p.waitForSelector('#p-home [data-report]');
    const href = await p.locator('#p-home [data-report]').getAttribute('href');
    assert.match(href, /^https:\/\/wa\.me\/\?text=/);
    const msg = decodeURIComponent(href.split('text=')[1]);
    assert.match(msg, /\*Laporan harian PB Tes\*/);
    assert.match(msg, /Gabah masuk: /);
    assert.match(msg, /Pengeluaran: Rp500\.000/);
    assert.match(msg, /Belum dibayar ke petani: /);
  });
  await step('printed receipt: the receipt goes to a Bluetooth printer', async () => {
    // A pretend printer that keeps what it is sent.
    const q = await newPage(390, 844);
    await q.context().addInitScript(() => {
      window.__printed = [];
      const ch = { properties: { write: true }, writeValue: async (b) => { window.__printed.push(...new Uint8Array(b.buffer || b)); } };
      const device = { gatt: { connected: false, async connect() { this.connected = true; return this; }, async getPrimaryServices() { return [{ getCharacteristics: async () => [ch] }]; } } };
      Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } });
    });
    await q.goto(APP);
    await q.fill('input[name=email]', mail('owner'));
    await q.fill('input[name=password]', PW);
    await q.click('form[data-form=auth] button[type=submit]');
    await q.waitForSelector('#p-home h1.ttl');
    await q.click('[data-tab=more]');
    await q.click('#p-more [data-go=history]');
    await q.waitForSelector('#p-history [data-print]');
    await q.locator('#p-history [data-print]').first().click();
    await q.waitForFunction(() => window.__printed.length > 50);
    const bytes = await q.evaluate(() => window.__printed);
    const txt = Buffer.from(bytes).toString('latin1');
    assert.match(txt, /Nota pembelian gabah/);
    assert.match(txt, /PB Tes - Haurgeulis/);
    assert.ok(bytes.every((x) => x < 128), 'only plain letters go to the printer');
    await q.close();
  });

  await step('a refresh picks up new and removed expenses, advances and orders, and the totals follow', async () => {
    const r = await p.evaluate(async () => {
      const db = window.gilingDb; // only there while `npm run dev` runs
      const orgId = Object.keys(localStorage).find((k) => k.startsWith('giling:data:')).slice('giling:data:'.length);
      const first = await db.loadOrg(orgId);
      const mill = first.mills[0].id, farmer = first.farmers[0].id, buyer = first.buyers[0].id;
      const ins = async (t, row) => { const { data, error } = await db.sb.from(t).insert(row).select().single(); if (error) throw error; return data; };
      const e = await ins('expenses', { mill_id: mill, kind: 'repair', amount_rp: 777 });
      await ins('advances', { org_id: orgId, farmer_id: farmer, amount_rp: 4321 });
      const o = await ins('orders', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 77 });
      await ins('sales', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 7, price_per_kg: 1, order_id: o.id });
      const second = await db.loadOrg(orgId, first);
      await db.sb.from('expenses').update({ deleted_at: new Date().toISOString() }).eq('id', e.id);
      const third = await db.loadOrg(orgId, second);
      const left = (d) => Number(d.advBal.find((b) => b.farmer_id === farmer)?.left_rp || 0);
      return {
        expAdded: second.expenses.some((x) => x.id === e.id), expGone: !third.expenses.some((x) => x.id === e.id),
        advGrew: left(second) - left(first), ordHere: second.orders.some((x) => x.id === o.id),
        delivered: Number(second.orderStatus.find((x) => x.order_id === o.id)?.delivered_kg || 0),
        sameCount: second.advances.length === first.advances.length + 1,
      };
    });
    assert.deepEqual(r, { expAdded: true, expGone: true, advGrew: 4321, ordHere: true, delivered: 7, sameCount: true });
  });

  // ------------------------------------------------ gate clerk
  const c = await newPage(360, 780);
  await step('the gate clerk sees no money and can only record trucks and paddy', async () => {
    await signUp(c, 'clerk');
    await c.waitForSelector('#p-home h1.ttl');
    await settle(c);
    const h = await text(c, '#p-home');
    assert.doesNotMatch(h, /Untung hari ini/);
    assert.doesNotMatch(h, /Pajak/);
    assert.equal(await c.locator('[data-tab=margin]').count(), 0);
    await c.click('[data-add]');
    const kinds = await sheet(c).locator('[data-flow]').evaluateAll((els) => els.map((e) => e.dataset.flow));
    assert.deepEqual(kinds, ['truck', 'buy']);
    await shot(c, '15-clerk-home');
    await sheet(c).locator('[data-close]').click();
    await c.click('[data-tab=more]');
    assert.equal(await c.locator('#p-more [data-go=money]').count(), 0);
    await c.click('#p-more [data-go=history]');
    await settle(c);
    assert.deepEqual(await c.locator('#p-history [data-hkind]').evaluateAll((els) => els.map((e) => e.dataset.hkind)), ['buys']);
    await c.click('#p-history [data-back]');
    await settle(c);
    assert.equal(await c.locator('form[data-form=member]').count(), 0);
    assert.equal(await c.locator('form[data-form=tax]').count(), 0);
  });

  // ------------------------------------------------ keeping the business honest
  const goWatch = async (q, tab) => {
    await q.click('[data-tab=more]');
    await q.click('#p-more [data-go=watch]');
    await q.waitForSelector('#p-watch [data-watch]');
    if (tab) await q.click(`#p-watch [data-watch=${tab}]`);
    await q.waitForTimeout(400);
  };
  await step('oversight: the owner sets an approval limit and makes the scale photo required', async () => {
    await goWatch(p, 'ok');
    await shot(p, '30-phone-watch-ok');
    const f = p.locator('form[data-form=rules]');
    await f.locator('input[name=limit]').fill('1000000');
    await f.locator('button[type=submit]').click();
    await p.waitForTimeout(1200);
    await p.locator('#p-watch [data-photorule]').first().click();
    await p.waitForTimeout(1200);
    assert.equal(await p.locator('#p-watch [data-photorule]').first().getAttribute('aria-checked'), 'true');
    assert.match(await text(p, '#p-watch'), /Rp1,0 jt/);
  });
  let photoBuy = '';
  await step('scale photo: the clerk cannot save without it, then the photo goes up with the purchase', async () => {
    await c.click('[data-tab=home]');
    await c.reload();
    await c.waitForSelector('#p-home h1.ttl');
    await settle(c);
    await add(c, 'buy');
    await sheet(c).locator('[data-who-input]').fill('Pak Foto');
    await sheet(c).locator('[data-fwnew]').click();
    await sheet(c).locator('[data-nx]').click();
    await keys(c, '800');
    await sheet(c).locator('[data-nx]').click();
    await keys(c, '21');
    await sheet(c).locator('[data-nx]').click();
    await clearKeys(c);
    await keys(c, '7500');
    await sheet(c).locator('[data-nx]').click();
    await sheet(c).locator('[data-save]').click();
    await sheet(c).locator('.ferr').waitFor();
    assert.match(await sheet(c).innerText(), /wajib foto timbangan/);
    const jpg = await c.evaluate(() => { const k = document.createElement('canvas'); k.width = 1600; k.height = 1200; const g = k.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1600, 1200); g.fillStyle = '#000'; g.font = '200px sans-serif'; g.fillText('800 kg', 300, 700); return k.toDataURL('image/jpeg', 0.95).split(',')[1]; });
    await sheet(c).locator('[data-photoin]').setInputFiles({ name: 'scale.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
    await sheet(c).locator('.pp img').waitFor();
    await shot(c, '31-phone-buy-photo');
    await sheet(c).locator('[data-save]').click();
    await sheet(c).locator('.okc').waitFor();
    await sheet(c).locator('[data-close]').click();
    await c.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length, null, { timeout: 15000 });
    const { data } = await adm.from('paddy_purchases').select('id, photo, mill_id').eq('gross_kg', 800).order('created_at', { ascending: false }).limit(1).single();
    assert.equal(data.photo, `${data.mill_id}/${data.id}.jpg`);
    const obj = await adm.storage.from('scale').download(data.photo);
    assert.ifError(obj.error);
    assert.ok(obj.data.size < 350000, 'photo made small');
    photoBuy = data.id;
  });
  await step('the owner opens the scale photo and clears a big payment', async () => {
    await p.reload();
    await p.waitForSelector('#p-home h1.ttl');
    await settle(p);
    await goWatch(p, 'ok');
    const row = p.locator('#p-watch .okr', { hasText: 'Pak Foto' });
    await row.locator('[data-photoid]').click();
    await p.locator('.lb.on .lbimg img').waitFor({ timeout: 10000 });
    await shot(p, '32-phone-photo');
    await p.locator('[data-lbclose]').click();
    await p.waitForTimeout(400);
    assert.equal(await p.locator('.lb').count(), 0);
    await row.locator('[data-okyes]').click();
    await p.waitForTimeout(1500);
    const { data } = await adm.from('paddy_purchases').select('pay_ok_at').eq('id', photoBuy).single();
    assert.ok(data.pay_ok_at, 'payment cleared');
  });
  await step('cash count: a short count shows as a warning sign with the amount', async () => {
    await goWatch(p, 'cash');
    const f = () => p.locator('form[data-form=cash]');
    await f().locator('input[name=counted_rp]').fill('2000000');
    await f().locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    await f().locator('input[name=counted_rp]').fill('1800000');
    await f().locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    const cash = await text(p, '#p-watch');
    assert.match(cash, /kurang Rp200\.000/);
    await p.locator('#p-watch details.parts summary').first().click();
    await shot(p, '33-phone-cash');
    await p.click('#p-watch [data-watch=sig]');
    await p.waitForTimeout(400);
    assert.match(await text(p, '#p-watch'), /kurang Rp200\.000/);
    await shot(p, '34-phone-signs');
    await p.click('[data-tab=alerts]');
    await p.waitForTimeout(400);
    assert.match(await text(p, '#p-alerts'), /Kas .* kurang Rp200\.000/);
  });
  await step('who changed what: the owner sees deletions and payments by name', async () => {
    await goWatch(p, 'log');
    const log = await text(p, '#p-watch');
    assert.match(log, /menghapus pembelian gabah/);
    assert.match(log, /mengizinkan bayar pembelian gabah 800 kg/);
    await shot(p, '35-phone-changes');
    // switch the rules off again for the rest of the tests
    await goWatch(p, 'ok');
    await p.locator('#p-watch [data-photorule]').first().click();
    await p.waitForTimeout(1000);
    const f = p.locator('form[data-form=rules]');
    await f.locator('input[name=limit]').fill('');
    await f.locator('button[type=submit]').click();
    await p.waitForTimeout(1000);
  });
  await step('the gate clerk does not see the oversight screen', async () => {
    await c.click('[data-tab=more]');
    assert.equal(await c.locator('#p-more [data-go=watch]').count(), 0);
    assert.equal(await c.locator('#p-more [data-go=legal]').count(), 0, 'the clerk sees no permits and tax screen');
  });
  await step('add a mill from the home screen: it starts with the first mill\'s machines and settings', async () => {
    assert.equal(await c.locator('[data-newmill]').count(), 0, 'the clerk sees no add-mill button');
    await p.click('[data-tab=home]');
    await p.waitForTimeout(500);
    const orgId = (await adm.from('memberships').select('org_id').eq('email', mail('owner')).eq('role', 'owner').single()).data.org_id;
    const before = (await adm.from('mills').select('id').eq('org_id', orgId)).data.length;
    await p.locator('#p-home [data-newmill]').click();
    await sheet(p).locator('form[data-form=newmill]').waitFor();
    await shot(p, '36-phone-add-mill');
    await sheet(p).locator('input[name=name]').fill('Haurgeulis');
    await sheet(p).locator('button[type=submit]').click();
    await p.waitForTimeout(800);
    assert.match(await text(p, '#toast'), /Sudah ada pabrik dengan nama itu/);
    await sheet(p).locator('input[name=name]').fill('Pabrik Tiga');
    await sheet(p).locator('input[name=capacity_t_day]').fill('35');
    await sheet(p).locator('button[type=submit]').click();
    await p.waitForSelector('#p-mill:not([hidden])');
    await p.waitForTimeout(800);
    assert.match(await text(p, '#p-mill'), /Pabrik Tiga/);
    const { data: m } = await adm.from('mills').select('*').eq('org_id', orgId).eq('name', 'Pabrik Tiga').single();
    const { data: first } = await adm.from('mills').select('*').eq('org_id', orgId).order('created_at').limit(1).single();
    assert.equal(Number(m.capacity_t_day), 35);
    assert.equal(m.milling_cost_per_kg, first.milling_cost_per_kg);
    assert.equal(m.hpp_per_kg, first.hpp_per_kg);
    const { data: mach } = await adm.from('machines').select('name').eq('mill_id', m.id);
    const { data: mach1 } = await adm.from('machines').select('name').eq('mill_id', first.id);
    assert.deepEqual(mach.map((x) => x.name).sort(), mach1.map((x) => x.name).sort());
    const after = (await adm.from('mills').select('id').eq('org_id', m.org_id)).data.length;
    assert.equal(after, before + 1);
    await shot(p, '37-phone-new-mill');
    await p.click('[data-back]');
  });
  await step('permits and tax: a permit ending soon warns, renewing it hides the old one, the 0.5% tax is worked out from sales', async () => {
    const orgId = (await adm.from('memberships').select('org_id').eq('email', mail('owner')).eq('role', 'owner').single()).data.org_id;
    await p.click('[data-tab=more]');
    await p.click('#p-more [data-go=legal]');
    await p.waitForSelector('#p-legal:not([hidden])');
    // tax: back to the 0.5% rule as a person
    const t = p.locator('form[data-form=tax]');
    await t.locator('select[name=entity]').selectOption('person');
    await t.locator('select[name=regime]').selectOption('final05');
    await t.locator('input[name=prior_turnover_rp]').fill('480000000');
    await t.locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    const legal = await text(p, '#p-legal');
    assert.match(legal, /PPh final 0,5%/);
    assert.match(legal, /Sisa bebas pajak tahun ini/);
    const { data: tx } = await adm.from('tax_settings').select('*').eq('org_id', orgId).single();
    assert.equal(tx.regime, 'final05'); assert.equal(Number(tx.prior_turnover_rp), 480000000);
    // a permit that ends in 10 days
    await p.locator('#p-legal [data-permit=scale]').click();
    await sheet(p).locator('form[data-form=permit]').waitFor();
    assert.equal(await sheet(p).locator('input[name=name]').inputValue(), 'Tera ulang timbangan');
    await sheet(p).locator('input[name=number]').fill('TR-001');
    await sheet(p).locator('input[name=expires_on]').fill(new Date(Date.now() + 10 * 864e5 + 7 * 3600e3).toISOString().slice(0, 10));
    await sheet(p).locator('button[type=submit]').click();
    await p.waitForTimeout(1500);
    assert.match(await text(p, '#p-legal'), /Habis dalam 10 hari/);
    await shot(p, '38-phone-permits');
    await p.click('#p-legal [data-back]');
    await p.click('[data-tab=alerts]');
    assert.match(await text(p, '#p-alerts'), /Tera ulang timbangan habis dalam 10 hari/);
    await p.locator('#p-alerts [data-watchgo=legal]').first().click();
    await p.waitForSelector('#p-legal:not([hidden])');
    await p.locator('#p-legal [data-renew]').first().click();
    await sheet(p).locator('form[data-form=permit]').waitFor();
    await sheet(p).locator('input[name=expires_on]').fill(new Date(Date.now() + 375 * 864e5).toISOString().slice(0, 10));
    await sheet(p).locator('button[type=submit]').click();
    await p.waitForTimeout(1800);
    assert.doesNotMatch(await text(p, '#p-legal'), /Habis dalam 10 hari/);
    const { data: pm } = await adm.from('permits').select('*').eq('org_id', orgId).order('created_at');
    assert.equal(pm.length, 2);
    assert.ok(pm[0].deleted_at && !pm[1].deleted_at);
    assert.equal(pm[1].number, 'TR-001');
    await p.click('#p-legal [data-back]');
  });

  // ------------------------------------------------ desktop, sample data
  const w = await newPage(1440, 900);
  await step('desktop: sample data company', async () => {
    await signUp(w, 'demo');
    await w.waitForSelector('[data-demo]');
    await w.click('[data-demo]');
    await w.waitForSelector('#wm h1', { timeout: 60000 });
    await w.waitForTimeout(1500);
    const o = await text(w, '#wm');
    assert.match(o, /Indramayu/);
    assert.match(o, /Untung 7 hari/);
    assert.match(o, /Petani terbaik/);
    assert.match(o, /Pajak bulan ini/);
    assert.match(o, /2 truk antre/);
    await shot(w, '16-web-overview');
    await w.locator('#wm').evaluate((e) => e.scrollTo(0, 900));
    await w.waitForTimeout(500);
    await shot(w, '17-web-overview-2');
  });
  await step('desktop: keyboard opens a mill, then the calculator', async () => {
    await w.keyboard.press('1');
    await w.waitForTimeout(800);
    assert.match(await text(w, '#wm .crumb'), /Indramayu/);
    await shot(w, '18-web-mill');
    await w.keyboard.press('u');
    await w.waitForTimeout(500);
    assert.match(await text(w, '#wm'), /Beli atau tunggu/);
    await shot(w, '19-web-margin');
  });
  await step('desktop: record a sale from the side button', async () => {
    await w.click('#wside [data-add]');
    await sheet(w).locator('[data-flow=sell]').click();
    await sheet(w).locator('[data-fw]').first().click();
    await sheet(w).locator('[data-nx]').click();
    await keys(w, '500');
    await sheet(w).locator('[data-nx]').click();
    await sheet(w).locator('[data-nx]').click();
    await shot(w, '20-web-sell-check');
    await sheet(w).locator('[data-save]').click();
    await sheet(w).locator('.okc').waitFor();
    await sheet(w).locator('[data-close]').click();
  });
  await step('desktop: payments and history from the keyboard', async () => {
    await w.click('#wm');
    await w.keyboard.press('b');
    await w.waitForTimeout(800);
    assert.match(await text(w, '#wm'), /Belum dibayar ke petani/);
    await shot(w, '30-web-money');
    await w.keyboard.press('r');
    await w.waitForTimeout(800);
    assert.match(await text(w, '#wm'), /Riwayat/);
    await w.click('#wm [data-hkind=sales]');
    await w.waitForTimeout(500);
    assert.match(await text(w, '#wm'), /Penjualan/);
    await shot(w, '31-web-history');
  });
  await step('desktop: alerts and settings', async () => {
    await w.click('#wside [data-wv=alerts]');
    await settle(w);
    await shot(w, '21-web-alerts');
    await w.click('#wside [data-wv=more]');
    await settle(w);
    assert.match(await text(w, '#wm'), /Tim/);
    await shot(w, '22-web-settings');
  });
  await step('a phone-sized window shows the sample company too', async () => {
    await w.setViewportSize({ width: 412, height: 915 });
    await w.waitForTimeout(800);
    assert.equal(await w.locator('#P').isVisible(), true);
    await shot(w, '23-phone-demo-home');
    await w.locator('#p-home').evaluate((e) => e.scrollTo(0, 1500));
    await w.waitForTimeout(400);
    await shot(w, '24-phone-demo-home-2');
    await w.locator('#p-home').evaluate((e) => e.scrollTo(0, 3000));
    await w.waitForTimeout(400);
    await shot(w, '25-phone-demo-home-3');
  });

  // ------------------------------------------------ a phone on the same Wi-Fi (plain http, not localhost)
  const lan = process.env.LAN_URL;
  if (lan) {
    await step('on plain http over Wi-Fi, records still save', async () => {
      const q = await newPage(390, 844);
      await q.goto(lan);
      await q.fill('input[name=email]', mail('owner'));
      await q.fill('input[name=password]', PW);
      await q.click('form[data-form=auth] button[type=submit]');
      await q.waitForSelector('#p-home h1.ttl');
      assert.equal(await q.evaluate(() => window.isSecureContext), false);
      await add(q, 'truck');
      await sheet(q).locator('[data-plate]').fill('T 1 WIFI');
      await sheet(q).locator('[data-save]').click();
      await sheet(q).locator('.okc').waitFor();
      await sheet(q).locator('[data-close]').click();
      await q.waitForTimeout(1500);
      const h = await text(q, '#p-home');
      assert.match(h, /T 1 WIFI/);
      assert.doesNotMatch(h, /belum terkirim/);
    });
  }

  // ------------------------------------------------ a stranger cannot start a company
  await step('a stranger who signs up is told to ask the owner, and cannot start a company', async () => {
    await setSwitch(false);
    try {
      const z = await newPage(390, 844);
      await signUp(z, 'stranger');
      await z.waitForSelector('form[data-form=org]');
      await z.fill('input[name=org]', 'Bukan punya saya');
      await z.fill('input[name=mill]', 'X');
      await z.click('form[data-form=org] button[type=submit]');
      await z.waitForFunction(() => document.querySelector('#org-err')?.textContent);
      assert.match(await z.locator('#org-err').innerText(), /belum bisa membuat perusahaan/);
      await z.close();
    } finally { await setSwitch(true); }
  });

  // ------------------------------------------------ forgot password
  await step('forgot password: the email link is requested', async () => {
    const q = await newPage(390, 844);
    await q.goto(APP);
    await q.click('[data-authmode=forgot]');
    await q.fill('input[name=email]', mail('owner'));
    await q.click('form[data-form=auth] button[type=submit]');
    await q.waitForFunction(() => document.querySelector('#auth-ok')?.textContent || document.querySelector('#auth-err')?.textContent);
    assert.equal(await q.locator('#auth-err').innerText(), '');
    assert.match(await q.locator('#auth-ok').innerText(), /tautannya sudah dikirim/);
    await shot(q, '26-forgot');
    // Open the link from the email.
    const link = await mailLink(mail('owner'), 'recovery');
    await q.goto(link);
    await q.waitForFunction(() => /Kata sandi baru/.test(document.querySelector('#A')?.innerText || ''));
    await q.fill('input[name=password]', 'new-password-456');
    await q.click('form[data-form=auth] button[type=submit]');
    try { await q.waitForSelector('#p-home h1.ttl', { timeout: 15000 }); } catch (e) { throw new Error('after new password: ' + (await q.locator('body').innerText()).slice(0, 300)); }
    await q.click('[data-tab=more]');
    await q.click('[data-signout]');
    await q.waitForSelector('form[data-form=auth]');
    assert.equal(await q.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giling:data:') || k === 'giling:me' || /auth-token/.test(k)).length), 0, 'sign-out leaves company data or the login on the phone');
    await q.fill('input[name=email]', mail('owner'));
    await q.fill('input[name=password]', 'new-password-456');
    await q.click('form[data-form=auth] button[type=submit]');
    await q.waitForSelector('#p-home h1.ttl');
  });

  assert.deepEqual(errors, [], 'the page had script errors');
  console.log(`\n${passed} checks passed, no script errors.`);
} catch (e) {
  console.error(e);
  if (errors.length) console.error('Script errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
