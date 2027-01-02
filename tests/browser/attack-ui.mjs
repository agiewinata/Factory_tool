// Tries to sneak a script into the app through every name a person can type: company, mill, farmer, village, phone, buyer,
// truck plate, machine, permit, note and staff email. Then opens every page, on phone and computer, and checks that none of it ran.
// Needs a database and the app. Run it on both: APP_URL=http://localhost:5173 npm run test:attack-ui (npm run dev),
// and APP_URL=http://localhost:4173 npm run test:attack-ui (npm run build && npm start -- -p 4173).
import assert from 'node:assert/strict';
import { Person } from '../api/api-help.js';
import { PAGES } from '../../src/lib/pages.ts';
import { add, anyoneMayStart, APP, close, go, isPhone, mail, open, PASSWORD, person, runAll, settle, sheet, signIn, step } from './helpers.mjs';

// Each one counts up window.__xss if it ever runs.
const PLANTED = [
  '<img src=x onerror="window.__xss=(window.__xss||0)+1">',
  '"><svg onload="window.__xss=(window.__xss||0)+1">',
  "'><script>window.__xss=(window.__xss||0)+1</script>",
  '</textarea><iframe srcdoc="<script>parent.__xss=1</script>">',
];
const day = (plus) => new Date(Date.now() + plus * 864e5).toISOString().slice(0, 10);

const owner = new Person();
async function send(method, path, body) {
  const { status, data } = await owner.ask(method, `/api/${path}`, body);
  assert.equal(status, 200, `${method} ${path}: ${status} ${JSON.stringify(data)}`);
  return data;
}
const post = (path, body) => send('POST', path, body);
let org;

/** A company where everything that can be typed holds a script. */
async function plant() {
  await anyoneMayStart(true);
  owner.email = await person('owner');
  assert.equal((await owner.signIn(PASSWORD)).status, 200);
  org = (await post('company', { name: PLANTED[0].slice(0, 60), mill: PLANTED[1].slice(0, 60), capacity: 30 })).id;
  await post('mills', { org_id: org, name: PLANTED[2].slice(0, 70), capacity_t_day: 20 });
  const { mills } = await send('GET', `sync?org=${org}`);
  const mill = mills.find((m) => m.name.includes('svg')).id;
  await post('machines', { mill_id: mill, name: PLANTED[3].slice(0, 60), service_every_days: 30 });
  await post('team', { org_id: org, email: `<img/src=x/onerror=window.__xss=1>-${Date.now()}@a.b`, role: 'viewer' });
  for (const [i, x] of PLANTED.entries()) {
    const farmer = (await post('farmers', { mill_id: mill, name: x.slice(0, 80), village: PLANTED[(i + 1) % 4].slice(0, 80), phone: '<b>0812</b>' })).id;
    const buyer = (await post('buyers', { mill_id: mill, name: x.slice(0, 80), phone: '"><b>' })).id;
    const truck = await post('gate', { mill_id: mill, plate: x.slice(0, 20), farmer_id: farmer });
    const paddy = { mill_id: mill, farmer_id: farmer, gross_kg: 1000 + i, moisture_pct: 20, price_per_kg: 7500 };
    await post('purchases', { ...paddy, gate_visit_id: i % 2 ? truck.id : null });
    await post('purchases', paddy); // the same one twice: a warning sign
    await post('milling', { mill_id: mill, farmer_id: farmer, paddy_kg: 1000, rice_kg: 620, broken_kg: 40, bran_kg: 80, husk_kg: 200 });
    const sale = await post('sales', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 100, price_per_kg: 12500 });
    if (i < 2) await send('PATCH', `sales?id=${sale.id}`, { deleted_at: new Date().toISOString() });
    const note = x.slice(0, 200);
    await post('advances', { mill_id: mill, farmer_id: farmer, amount_rp: 100000 + i, note });
    await post('expenses', { mill_id: mill, kind: 'other', amount_rp: 5000, note });
    await post('orders', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 500, note, due_on: day(-3) });
    await post('cash', { mill_id: mill, counted_rp: 1000, note });
    // Milling for others, a quality sheet, the dryer, a field, an old bill, a scale, and an Excel file with names like these.
    const lotOwner = (await post('toll-owners', { mill_id: mill, name: x.slice(0, 80), kind: 'other', phone: '"><b>' })).id;
    if (i) await post('toll-terms', { mill_id: mill, owner_id: lotOwner, fee_how: 'paddy', fee_rp: 500, extras: 'owner' });
    const lot = (await post('toll-lots', { mill_id: mill, owner_id: lotOwner, paddy_kg: 1000, doc_no: x.slice(0, 60), note })).id;
    if (i) {
      const run = await post('toll-runs', { mill_id: mill, lot_id: lot, paddy_kg: 900, rice_kg: 500 });
      await post('toll-outs', { mill_id: mill, lot_id: lot, item: 'rice', kg: 100, taken_by: x.slice(0, 80) });
      await post('quality', { mill_id: mill, toll_run_id: run.id, water_pct: 13, broken_pct: 10 + i * 5, menir_pct: 0.3, note });
    }
    await post('drying', { mill_id: mill, lot_id: lot, how: 'sun', wet_kg: 50, wet_pct: 22, note });
    await post('plantings', { mill_id: mill, farmer_id: farmer, area_ha: 1, variety: x.slice(0, 40), planted_on: day(-90), harvest_on: day(i * 9), expected_kg: 5000 });
    await post('devices', { mill_id: mill, kind: i % 2 ? 'scale' : 'dryer', name: x.slice(0, 60) });
    await post('import', { id: crypto.randomUUID(), mill_id: mill, name: x.slice(0, 120), farmers: [{ id: crypto.randomUUID(), name: `${x.slice(0, 70)}${i}` }], debts: [{ id: crypto.randomUUID(), buyer_id: buyer, amount_rp: 5000, since_on: day(-40), note }] });
    await send('PATCH', `buyers?id=${buyer}`, { limit_rp: 1000, pay_days: 0 });
    const { id: permit } = await post('permits', { org_id: org, mill_id: i % 2 ? mill : null, kind: 'other', name: x.slice(0, 80), number: x.slice(0, 60), note, expires_on: day(i * 9 - 5) });
    const { status } = await owner.ask('PUT', `/api/files/${crypto.randomUUID()}?${new URLSearchParams({ org, permit, name: x.replaceAll('/', '').slice(0, 120) })}`, Buffer.from('%PDF-1.4'), { 'content-type': 'application/pdf' });
    assert.equal(status, 200, 'the document is planted');
    await post('notices', { mill_id: mill, kind: 'alert', body: x });
    const report = await post('notices', { mill_id: mill, kind: 'report', topic: 'machine', body: x });
    if (i % 2) await send('PATCH', `notices?id=${report.id}`, { reply: x, ...(i > 2 ? { done_at: new Date().toISOString() } : {}) });
    if (!i) await send('PATCH', `farmers?id=${farmer}`, { phone: null });
  }
  await post('stock', { mill_id: mill, item: 'rice', kg: 500, note: PLANTED[0] });
  await send('PATCH', `mills?id=${mill}`, { approve_over_rp: 1000000 });
}

async function check(p, where) {
  const found = await p.evaluate(() => ({ ran: window.__xss || 0, planted: document.querySelectorAll('img[src="x"], iframe, svg[onload], [onerror], [onload]').length }));
  assert.deepEqual(found, { ran: 0, planted: 0 }, where);
}
/** Taps every one of these, and looks after each tap. */
async function each(p, selector, where) {
  for (const button of await p.locator(selector).all()) { await button.click(); await settle(p, 300); await check(p, where); }
}

const everyPage = (width) => () => step(`${width}px: no planted script ran on any page`, async () => {
  const p = await open(width);
  await p.goto(APP);
  await signIn(p, 'owner');
  await p.waitForSelector('#p-home h1, #wm h1');
  await settle(p);
  for (const name of Object.keys(PAGES)) {
    if (name !== 'menu' || await isPhone(p)) await go(p, name);
    await settle(p, 600);
    await check(p, name);
    if (name === 'history') await each(p, '[data-hkind]', 'a tab of the history');
    await each(p, 'details summary', `${name}, opened further`);
    if (name === 'farmers') { await p.locator('[data-farmer]').first().click(); await settle(p, 400); await check(p, 'one farmer'); }
    for (const [page, line] of [['toll', '.row[href*="id="]'], ['toll', '[data-owner]'], ['quality', '[data-sheet]'], ['quality', '[data-batch]'], ['buyers', '[data-buyer]']]) if (name === page) {
      await p.locator(line).first().click(); await settle(p, 400); await check(p, `${page}: ${line}`); await p.locator('[data-back]').first().click(); await settle(p, 300);
    }
    if (name === 'reports') { await p.locator('[data-answer]').first().click(); await check(p, 'answering a report'); }
    const renew = p.locator('button[data-renew]').first();
    if (await renew.count()) { await renew.click(); await settle(p, 400); await check(p, 'renewing a permit'); await close(p); }
  }
  for (const kind of ['truck', 'buy', 'mill', 'sell']) {
    await go(p, 'home');
    await add(p, kind);
    await settle(p, 400);
    await check(p, `recording: ${kind}`);
    await close(p);
  }
  await p.context().close();
});

const insideAFrame = () => step('the app shows nothing inside another site\'s frame', async () => {
  const p = await open(1000);
  // The browser already refuses the frame because of our headers; without them the page itself has to refuse.
  await p.route(`${APP}/`, async (route) => {
    const answer = await route.fetch(), headers = { ...answer.headers() };
    delete headers['x-frame-options'];
    delete headers['content-security-policy'];
    await route.fulfill({ response: answer, headers });
  });
  await p.setContent(`<iframe src="${APP}/" style="width:400px;height:600px"></iframe>`);
  await settle(p, 3000);
  const frame = p.frames()[1];
  assert.equal(new URL(frame.url()).origin, APP, 'the frame loaded the app');
  assert.equal(await frame.evaluate(() => document.body.innerText.trim()), '');
  await p.context().close();
});

const removedStaff = () => step('a removed staff member loses the saved copy of the company on their phone', async () => {
  await person('viewer');
  const { id } = await post('team', { org_id: org, email: mail('viewer'), role: 'viewer' });
  const p = await open();
  await p.goto(APP);
  await signIn(p, 'viewer');
  await p.waitForSelector('#p-home h1');
  await settle(p);
  const copies = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giling:data:')).length);
  assert.equal(await copies(), 1);
  await send('DELETE', `team?id=${id}`);
  await p.reload();
  await p.waitForSelector('form[data-form=org]');
  assert.equal(await copies(), 0);
  await p.context().close();
});

await runAll([plant, everyPage(390), everyPage(1440), insideAFrame, removedStaff, () => anyoneMayStart(false)]);
