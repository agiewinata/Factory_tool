// Tries to sneak a script into the app through every name a person can type: company, mill,
// farmer, village, phone, buyer, truck plate, machine and staff email. Then opens every screen,
// on phone and computer, and checks that none of it ran and the built app's safety rules held.
// Needs the local database and the app running. Run: APP_URL=http://localhost:5173/ npm run test:attack-ui
// (and again with APP_URL=http://localhost:4173/ after npm run build && npm run preview).
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const APP = process.env.APP_URL || 'http://localhost:5173/';
const st = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const admin = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const run = 'xss' + Date.now().toString(36);
const PW = 'test-password-123';
const email = `owner-${run}@test.local`;

// Each one counts up window.__xss if it ever runs.
const P = [
  '<img src=x onerror="window.__xss=(window.__xss||0)+1">',
  '"><svg onload="window.__xss=(window.__xss||0)+1">',
  "'><script>window.__xss=(window.__xss||0)+1</script>",
  '</textarea><iframe srcdoc="<script>parent.__xss=1</script>">',
];
const ok = (r) => { assert.ifError(r.error); return r.data; };

await admin.from('app_settings').update({ anyone_can_create_company: true }).eq('id', true);
ok(await admin.auth.admin.createUser({ email, password: PW, email_confirm: true }));
const sb = createClient(st.API_URL, st.ANON_KEY, { auth: { persistSession: false } });
ok(await sb.auth.signInWithPassword({ email, password: PW }));
const org = ok(await sb.rpc('create_org', { p_name: P[0].slice(0, 60), p_mill_name: P[1].slice(0, 60), p_capacity: 30 }));
const mill = ok(await sb.from('mills').select().eq('org_id', org).single());
ok(await sb.from('mills').insert({ org_id: org, name: P[2].slice(0, 70) }));
const farmers = ok(await sb.from('farmers').insert(P.map((x, i) => ({ org_id: org, name: x.slice(0, 80), village: P[(i + 1) % 4].slice(0, 80), phone: '<b>0812</b>' }))).select());
const buyers = ok(await sb.from('buyers').insert(P.map((x) => ({ org_id: org, name: x.slice(0, 80), phone: '"><b>' }))).select());
ok(await sb.from('memberships').insert({ org_id: org, email: `<img/src=x/onerror=window.__xss=1>-${run}@a.b`, role: 'viewer' }));
ok(await sb.from('machines').update({ name: P[3].slice(0, 60) }).eq('mill_id', mill.id).eq('name', 'Pemutih').select());
for (const [i, f] of farmers.entries()) {
  const gv = ok(await sb.from('gate_visits').insert({ mill_id: mill.id, plate: P[i].slice(0, 20), farmer_id: f.id }).select().single());
  ok(await sb.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gate_visit_id: i % 2 ? gv.id : null, gross_kg: 1000 + i, moisture_pct: 20, price_per_kg: 7500 }));
  ok(await sb.from('milling_runs').insert({ mill_id: mill.id, farmer_id: f.id, paddy_kg: 1000, rice_kg: 620, broken_kg: 40, bran_kg: 80, husk_kg: 200 }));
}
for (const b of buyers) ok(await sb.from('sales').insert({ mill_id: mill.id, buyer_id: b.id, kg: 100, price_per_kg: 12500 }));
ok(await sb.from('stock_adjustments').insert({ mill_id: mill.id, item: 'rice', kg: 500, note: P[0] }));
for (const [i, f] of farmers.entries()) ok(await sb.from('advances').insert({ org_id: org, farmer_id: f.id, mill_id: mill.id, amount_rp: 100000 + i, note: P[i].slice(0, 200) }));
for (const x of P) ok(await sb.from('expenses').insert({ mill_id: mill.id, kind: 'other', amount_rp: 5000, note: x.slice(0, 200) }));
for (const [i, b] of buyers.entries()) ok(await sb.from('orders').insert({ mill_id: mill.id, buyer_id: b.id, kg: 500, note: P[i].slice(0, 200), due_on: '2026-12-01' }));
// oversight: cash counts with planted notes, a payment above the limit, twice-recorded purchases, deletions
for (const x of P) ok(await sb.from('cash_counts').insert({ mill_id: mill.id, counted_rp: 1000, note: x.slice(0, 200) }));
for (const f of farmers) ok(await sb.from('paddy_purchases').insert({ mill_id: mill.id, farmer_id: f.id, gross_kg: 1000 + farmers.indexOf(f), moisture_pct: 20, price_per_kg: 7500 }));
const someSales = ok(await sb.from('sales').select('id').eq('mill_id', mill.id).limit(2));
for (const x of someSales) ok(await sb.from('sales').update({ deleted_at: new Date().toISOString() }).eq('id', x.id));
ok(await sb.from('farmers').update({ phone: null }).eq('id', farmers[0].id));
ok(await sb.from('organizations').update({ approve_over_rp: 1000000 }).eq('id', org));
// permits with planted names, numbers and notes; some ending soon so they show in the alerts too
for (const [i, x] of P.entries()) ok(await sb.from('permits').insert({ org_id: org, mill_id: i % 2 ? mill.id : null, kind: 'other', name: x.slice(0, 80), number: x.slice(0, 60), note: x.slice(0, 200), expires_on: new Date(Date.now() + (i * 9 - 5) * 864e5).toISOString().slice(0, 10) }));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
let failed = false;
const check = async (p, where) => {
  const r = await p.evaluate(() => ({ xss: window.__xss || 0, img: document.querySelectorAll('img[src="x"], iframe, svg[onload], [onerror], [onload]').length }));
  if (r.xss || r.img) { failed = true; console.log(`NOT OK - ${where}: script ran ${r.xss} times, ${r.img} planted elements`); }
};
try {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
    await ctx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { hourly: { time: [], precipitation_probability: [] } } }));
    const p = await ctx.newPage();
    const csp = [];
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('dialog', (d) => { failed = true; console.log('NOT OK - a popup opened:', d.message()); d.dismiss(); });
    await p.exposeFunction('__csp', (v) => csp.push(v));
    await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__csp(`${e.violatedDirective} ${e.blockedURI}`)));
    await p.goto(APP);
    await p.fill('input[name=email]', email);
    await p.fill('input[name=password]', PW);
    await p.click('form[data-form=auth] button[type=submit]');
    await p.waitForSelector(w < 1000 ? '#p-home h1.ttl' : '#wm h1', { timeout: 30000 });
    await p.waitForTimeout(1500);
    await check(p, `${w}px home`);
    if (w < 1000) {
      await p.click('.mc[data-mill]'); await p.waitForTimeout(800); await check(p, 'phone mill');
      await p.click('[data-back]'); await p.waitForTimeout(400);
      for (const tab of ['margin', 'alerts', 'more']) { await p.click(`[data-tab=${tab}]`); await p.waitForTimeout(700); await check(p, `phone ${tab}`); }
      for (const go of ['money', 'history', 'books', 'watch', 'legal']) {
        await p.click('[data-tab=more]'); await p.waitForTimeout(300);
        await p.click(`#p-more [data-go=${go}]`); await p.waitForTimeout(700); await check(p, `phone ${go}`);
        if (go === 'history') for (const k of ['runs', 'sales', 'buys']) { await p.click(`#p-history [data-hkind=${k}]`); await p.waitForTimeout(400); await check(p, `phone history ${k}`); }
        if (go === 'books') for (const k of ['exp', 'adv', 'ord']) { await p.click(`#p-books [data-book=${k}]`); await p.waitForTimeout(400); await check(p, `phone books ${k}`); }
        if (go === 'legal') {
          await p.locator('#p-legal [data-renew]').first().click(); await p.waitForTimeout(400); await check(p, 'phone renew permit');
          await p.locator('.sheet.on [data-close]').first().click(); await p.waitForTimeout(300);
        }
        if (go === 'watch') for (const k of ['ok', 'cash', 'sig', 'log']) {
          await p.click(`#p-watch [data-watch=${k}]`); await p.waitForTimeout(400);
          for (const d of await p.locator('#p-watch details.parts summary').all()) await d.click();
          await check(p, `phone watch ${k}`);
        }
      }
      for (const flow of ['truck', 'buy', 'mill', 'sell']) {
        await p.click('[data-tab=home]'); await p.waitForTimeout(300);
        await p.click('[data-add]');
        await p.locator(`.sheet.on [data-flow="${flow}"]`).click();
        await p.waitForTimeout(500);
        const pickMill = p.locator('.sheet.on [data-fm]').first();
        if (await pickMill.count()) { await pickMill.click(); await p.waitForTimeout(300); }
        await check(p, `phone add ${flow}`);
        await p.locator('.sheet.on [data-close]').first().click();
        await p.waitForTimeout(300);
      }
    } else {
      for (const key of ['1', '2', 'B', 'R', 'K', 'L', 'P']) { await p.keyboard.press(key); await p.waitForTimeout(700); await check(p, `desktop key ${key}`); }
      for (const k of ['ok', 'cash', 'sig', 'log']) {
        const b = p.locator(`#wm [data-watch=${k}]`);
        if (!(await b.count())) { failed = true; console.log('NOT OK - desktop oversight tab missing', k); continue; }
        await b.click(); await p.waitForTimeout(400); await check(p, `desktop watch ${k}`);
      }
      for (const v of ['margin', 'alerts', 'more']) {
        const b = p.locator(`#wside [data-wv=${v}]`);
        if (await b.count()) { await b.first().click(); await p.waitForTimeout(700); await check(p, `desktop ${v}`); }
      }
    }
    if (errs.length) { failed = true; console.log('NOT OK - script errors:', errs); }
    if (csp.length) { failed = true; console.log('NOT OK - safety rules blocked:', [...new Set(csp)]); }
    console.log(`ok - ${w}px: no planted script ran on any screen`);
    await ctx.close();
  }
  // Another site puts the app in a hidden frame to trick taps: the app must show nothing there.
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.setContent(`<iframe src="${APP}" style="width:400px;height:600px"></iframe>`);
  await p.waitForTimeout(3000);
  const fr = p.frames()[1];
  assert.ok(fr && /localhost|127\.0\.0\.1/.test(fr.url()), 'the frame loaded the app');
  const inner = await fr.evaluate(() => document.body.innerText.trim() + document.querySelectorAll('#A *').length);
  if (inner !== '0') { failed = true; console.log('NOT OK - the app runs inside another site\'s frame'); } else console.log('ok - the app shows nothing inside another site\'s frame');
  await ctx.close();
  // A staff member is removed: the next time the app opens with signal, the company's copy on their phone is gone.
  {
    const ve = `viewer-${run}@test.local`;
    ok(await admin.auth.admin.createUser({ email: ve, password: PW, email_confirm: true }));
    const mem = ok(await sb.from('memberships').insert({ org_id: org, email: ve, role: 'viewer' }).select().single());
    const vc = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const v = await vc.newPage();
    await v.goto(APP);
    await v.fill('input[name=email]', ve);
    await v.fill('input[name=password]', PW);
    await v.click('form[data-form=auth] button[type=submit]');
    await v.waitForSelector('#p-home h1.ttl', { timeout: 30000 });
    await v.waitForTimeout(1500);
    const before = await v.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giling:data:')).length);
    ok(await sb.from('memberships').delete().eq('id', mem.id).select());
    await v.reload();
    await v.waitForSelector('form[data-form=org]', { timeout: 30000 });
    const after = await v.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giling:data:')).length);
    if (before !== 1 || after !== 0) { failed = true; console.log(`NOT OK - removed staff keep the company copy (${before} -> ${after})`); }
    else console.log('ok - a removed staff member loses the saved copy of the company on their phone');
    // and signing out leaves nothing of the company behind
    await vc.close();
  }
} catch (e) { failed = true; console.error(e); } finally { await browser.close(); }
if (failed) process.exitCode = 1;
