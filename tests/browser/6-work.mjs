// Milling for others, the quality of a batch, the dryer, harvests, buyers on credit, the report for a bank, a scale, old records from
// Excel, and a person who gets another job: each on the phone of whoever does it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { add, APP, downloadExcel, go, keys, mail, next, open, person, save, see, settle, sheet, shot, signIn, sql, step, submit, text, waText } from './helpers.mjs';
import { clerksPhone, ownersPhone } from './people.mjs';

const day = (plus = 0) => new Date(Date.now() + 7 * 3600e3 + plus * 864e5).toISOString().slice(0, 10);
const news = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // as when the phone is picked up again
const sent = (p) => p.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
const bigNumber = async (p, page, name) => (await p.locator(`${page} .lines > div`, { hasText: name }).first().locator('b').innerText()).trim();
/** An Excel file made by another program, from { sheet: [[cells]] }. */
function excelFile(sheets, path) {
  execFileSync('python3', ['-c', 'import openpyxl,json,sys\nwb=openpyxl.Workbook();wb.remove(wb.active)\nfor n,rows in json.loads(sys.argv[1]).items():\n  ws=wb.create_sheet(n)\n  for r in rows: ws.append(r)\nwb.save(sys.argv[2])', JSON.stringify(sheets), path]);
  return readFileSync(path);
}

export default async function work() {
  const p = await ownersPhone(), c = await clerksPhone();
  const [{ org_id: org }] = await sql('select org_id from public.memberships where email = $1', [mail('owner')]);
  const [mill] = await sql('select id, name from public.mills where org_id = $1 order by created_at', [org]);

  await step('jasa giling: the clerk takes the paddy in, and sees no fee or agreement', async () => {
    await news(c);
    await go(c, 'toll');
    await c.locator('#p-toll form[data-form=lot] [name=owner]').fill('Pak Haji Contoh');
    await c.locator('#p-toll form[data-form=lot] [name=kind]').waitFor(); // somebody new: what kind of owner
    await submit(c, 'lot', { paddy_kg: '2000', moisture_pct: '14.1', sacks: '38' });
    await see(c, '#p-toll .row', /Pak Haji Contoh/);
    await shot(c, '70-phone-toll-clerk');
    await sent(c);
    await news(c);
    await c.locator('#p-toll .row', { hasText: 'Pak Haji Contoh' }).first().click();
    await see(c, '#p-toll h1', /Pak Haji Contoh/);
    assert.doesNotMatch(await text(c, '#p-toll'), /Rp|Kesepakatan|Hasil giling/);
    assert.match(await waText(c.locator('#p-toll a.wa').first()), /2\.000 kg/);
  });
  await step('jasa giling: the fee is agreed, milled, handed back and paid, and none of it is in the stock of the mill', async () => {
    await go(p, 'stock');
    const stock = await text(p, '#p-stock .lines, #p-stock .silos');
    await go(p, 'toll');
    await news(p);
    await p.locator('#p-toll .row', { hasText: 'Pak Haji Contoh' }).first().click();
    await submit(p, 'terms', { fee_how: 'rice', fee_rp: '900', extras: 'owner' });
    await see(p, '#p-toll', /Rp900 per kg beras/);
    await submit(p, 'tollrun', { paddy_kg: '2000', rice_kg: '1120', broken_kg: '60', bran_kg: '180', husk_kg: '400' });
    await sent(p); await news(p);
    await see(p, '#p-toll .lines', /Ongkos giling[\s\S]*Rp1\.008\.000/);
    assert.equal(await bigNumber(p, '#p-toll', 'Beras untuk pemilik'), '1.120 kg');
    await settle(p, 500);
    await shot(p, '71-phone-toll-lot');
    for (const item of ['rice', 'broken', 'bran', 'husk']) {
      await p.locator('#p-toll form[data-form=tollout] [name=item]').waitFor();
      await submit(p, 'tollout', { item });
      await sent(p); await news(p);
      await settle(p, 600);
    }
    await submit(p, 'tollfee', { how: 'transfer' });
    await see(p, '#p-toll .lotstate', /Selesai/);
    await sent(p); await news(p);
    const [lot] = await sql("select l.settled_at from public.toll_lots l join public.toll_owners o on o.id = l.owner_id where o.name = 'Pak Haji Contoh'");
    assert.ok(lot.settled_at, 'the database says the same');
    await shot(p, '72-phone-toll-done');
    await go(p, 'stock');
    assert.equal(await text(p, '#p-stock .lines, #p-stock .silos'), stock);
    await go(p, 'books');
    await see(p, '#p-books', /jasa giling/i);
  });
  await step('the quality of a batch: while typing it says the class, the sheet shows it next to the limits, prints, and goes to the buyer', async () => {
    await go(p, 'quality');
    await p.locator('#p-quality [data-batch]').first().click();
    const form = p.locator('#p-quality form[data-form=sheet]');
    for (const [name, value] of [['water_pct', '13.4'], ['broken_pct', '18'], ['menir_pct', '0.4']]) await form.locator(`[name=${name}]`).fill(value);
    await p.waitForSelector('#p-quality [data-grade=medium]');
    await form.locator('[name=broken_pct]').fill('12,5'.replace(',', '.'));
    await p.waitForSelector('#p-quality [data-grade=premium]');
    await shot(p, '73-phone-measure');
    await form.locator('button[type=submit]').click();
    await sent(p); await news(p);
    await p.locator('#p-quality [data-sheet]').first().click();
    await see(p, '#p-quality .verdict', /Masuk batas premium/);
    await see(p, '#p-quality', /bukan sertifikat/);
    await settle(p, 500);
    await shot(p, '74-phone-sheet');
    assert.match(await waText(p.locator('#p-quality a.wa').first()), /Q\d{6}-\d+[\s\S]*12,5%/);
    await p.evaluate(() => { window.print = () => { window.__printed = true; }; });
    await p.click('#p-quality [data-printpage]');
    assert.ok(await p.evaluate(() => window.__printed));
    await p.emulateMedia({ media: 'print' });
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#pnav, #p-quality [data-printpage], #p-quality .ptop button')].filter((e) => e.getClientRects().length).length), 0, 'no buttons on paper');
    await shot(p, '75-paper-sheet');
    await p.emulateMedia({ media: null });
  });
  await step('the dryer: a load goes in and comes out, and what is missing besides the water is named', async () => {
    await go(p, 'drying');
    await submit(p, 'load', { wet_kg: '5000', wet_pct: '24' });
    await sent(p); await news(p);
    await p.locator('#p-drying [data-drydone]').first().click();
    await p.locator('#p-drying form[data-form=dried] [name=dry_pct]').fill('14');
    await see(p, '#p-drying', /hasilnya sekitar 4\.419 kg/);
    await p.locator('#p-drying form[data-form=dried] [name=fuel]').selectOption('diesel');
    await submit(p, 'dried', { dry_kg: '4200', fuel_amount: '35' });
    await see(p, '#p-drying .row', /219 kg hilang selain air/);
    await shot(p, '76-phone-drying');
    await go(p, 'signals');
    await see(p, '#p-signals', /hilang selain air|pengering/i);
  });
  await step('the harvest calendar: the day fills itself in, and a field that is nearly ripe asks for a call', async () => {
    await go(p, 'harvest');
    await p.locator('#p-harvest form[data-form=planting] [name=farmer]').fill('Pak Wahyu');
    await p.locator('#p-harvest form[data-form=planting] [name=area_ha]').fill('2');
    await p.locator('#p-harvest form[data-form=planting] [name=planted_on]').fill(day(-95));
    assert.equal(await p.locator('#p-harvest [name=harvest_on]').first().inputValue(), day(5));
    assert.equal(await p.locator('#p-harvest [name=expected_kg]').first().inputValue(), '11000');
    await p.locator('#p-harvest form[data-form=planting] button[type=submit]').click();
    await sent(p); await news(p);
    await see(p, '#p-harvest [data-planting]', /Pak Wahyu[\s\S]*5 hari lagi/);
    await settle(p, 500);
    await shot(p, '77-phone-harvest');
    await go(p, 'alerts');
    await see(p, '#p-alerts', /Pak Wahyu/);
    await go(p, 'harvest');
    await p.locator('#p-harvest [data-called]').first().click();
    await see(p, '#p-harvest', /Tidak ada yang perlu ditelepon/);
  });
  await step('a buyer who owes: an old bill, a limit, a reminder that is ready, and a sale above the limit says so', async () => {
    await go(p, 'buyers');
    await submit(p, 'oldbill', { buyer: 'Agen Lama Contoh', amount_rp: '3000000', since_on: day(-50), note: 'Nota 7' });
    await sent(p); await news(p);
    await p.locator('#p-buyers [data-buyer]', { hasText: 'Agen Lama Contoh' }).click();
    await submit(p, 'credit', { limit_rp: '3500000', pay_days: '7' });
    await see(p, '#p-buyers .lines', /Masih boleh utang[\s\S]*Rp500\.000/);
    await settle(p, 500);
    await shot(p, '78-phone-buyer');
    assert.match(await waText(p.locator('#p-buyers a.wa').first()), /Agen Lama Contoh[\s\S]*Rp3\.000\.000/);
    await go(p, 'home');
    await add(p, 'sell');
    await sheet(p).locator('[data-who-input]').pressSequentially('Agen Lama');
    await sheet(p).locator('[data-fw]').first().click();
    await next(p); // what is sold: rice
    await keys(p, '100');
    await next(p);
    await keys(p, '13000');
    await next(p);
    await see(p, '.sheet.on', /batas/);
    await shot(p, '79-phone-over-limit');
    await save(p);
    await sheet(p).locator('[data-close]').first().click();
    await sent(p); await news(p);
    await go(p, 'signals');
    await see(p, '#p-signals', /Agen Lama Contoh/);
  });
  await step('the report for a bank: twelve months, where everything stands, on paper and in Excel, for the owner only', async () => {
    await go(p, 'bank');
    await see(p, '#p-bank', /Posisi|hari ini|Stok/);
    await settle(p);
    await shot(p, '80-phone-bank');
    const { sheets } = await downloadExcel(p, '#p-bank [data-xlsx]', 'bank');
    assert.ok(Object.values(sheets)[0].length >= 5);
    await c.goto(`${APP}/bank`);
    await c.waitForURL(`${APP}/`);
  });
  let scale;
  await step('a scale: connected by the owner, its weight shows at the gate, and the truck minus the empty truck is the paddy', async () => {
    await go(p, 'devices');
    await submit(p, 'device', { kind: 'scale', name: 'Timbangan gerbang' });
    await p.locator('#p-devices [data-newkey]').first().click();
    scale = (await text(p, '#p-devices [data-key]')).trim();
    assert.match(scale, /^giling_[0-9a-f]{64}$/);
    await settle(p, 400);
    await shot(p, '81-phone-devices');
    await p.reload();
    await p.waitForSelector('#p-devices [data-device]');
    assert.doesNotMatch(await text(p, '#p-devices'), /giling_[0-9a-f]/, 'the key is shown once');
    let kg = 8420;
    const timer = setInterval(() => fetch(`${APP}/api/readings`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${scale}` }, body: JSON.stringify({ kg, stable: true }) }).catch(() => {}), 600);
    try {
      await c.reload();
      await c.waitForSelector('#p-home h1');
      await add(c, 'buy');
      await sheet(c).locator('[data-who-input]').pressSequentially('Pak Wahyu');
      await sheet(c).locator('[data-fw]').first().click();
      await next(c);
      await see(c, '[data-scale] .now', /8\.420 kg/);
      await c.click('[data-scale] [data-full]');
      kg = 3120;
      await see(c, '[data-scale] .now', /3\.120 kg/);
      await settle(c, 300);
      await shot(c, '82-phone-scale');
      await c.click('[data-scale] [data-empty]');
      assert.equal(await sheet(c).locator('#ro').innerText(), '5.300');
      await next(c); await keys(c, '21'); await next(c); await keys(c, '7000'); await next(c);
      await save(c);
      await sheet(c).locator('[data-close]').first().click();
      await sent(c);
    } finally { clearInterval(timer); }
    const [bought] = await sql('select weighed, gross_kg::float as kg from public.paddy_purchases where mill_id = $1 order by created_at desc limit 1', [mill.id]);
    assert.deepEqual(bought, { weighed: 'scale', kg: 5300 });
  });
  await step('old records: the page says what is wrong with a file, saves a good one, and takes it back', async () => {
    await go(p, 'import');
    const pick = (name, buffer) => p.locator('#p-import [data-importfile]').setInputFiles({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
    await pick('bukan.xlsx', Buffer.from('<html>bukan excel</html>'));
    await see(p, '#p-import [role=alert]', /bukan file Excel/i);
    await pick('salah.xlsx', excelFile({ Petani: [['Nama', 'Desa'], ['Pak Impor Satu', 'Contoh'], [null, 'Tanpa nama']] }, 'test-shots/salah.xlsx'));
    await see(p, '#p-import [data-wrongs]', /baris 3/i);
    assert.equal(await p.locator('#p-import [data-saveimport]').count(), 0, 'nothing is saved while something is wrong');
    await pick('catatan lama.xlsx', excelFile({ Petani: [['Nama', 'Desa', 'No HP'], ['Pak Impor Satu', 'Contoh', '0812'], ['Pak Wahyu', null, null]], Pembeli: [['Nama', 'Batas utang (Rp)', 'Jatuh tempo (hari)'], ['Agen Impor', 5000000, 14]], Utang: [['Siapa', 'Nama', 'Jumlah (Rp)', 'Sejak tanggal'], ['Pembeli', 'Agen Impor', 1250000, day(-20)]] }, 'test-shots/lama.xlsx'));
    await see(p, '#p-import [data-found]', /Petani[\s\S]*1/);
    await settle(p, 400);
    await shot(p, '83-phone-import');
    await p.click('#p-import [data-saveimport]');
    await see(p, '#p-import [data-import]', /catatan lama\.xlsx/);
    await go(p, 'buyers');
    await see(p, '#p-buyers [data-buyer]', /Agen Impor/);
    await go(p, 'import');
    await p.locator('#p-import [data-undoimport]').first().click();
    await p.waitForFunction(() => !document.querySelector('#p-import [data-import]'));
    assert.equal((await sql("select 1 from public.farmers where name = 'Pak Impor Satu' and deleted_at is null")).length, 0);
    const { sheets } = await downloadExcel(p, '#p-import [data-sample]', 'import-sample');
    assert.deepEqual(Object.keys(sheets).length, 4);
  });
  await step('somebody who gets another job: the phone forgets what the old one could see, without signing in again', async () => {
    await person('mover');
    await sql("insert into public.memberships (org_id, mill_id, role, email) values ($1, $2, 'manager', $3)", [org, mill.id, mail('mover')]);
    const m = await open();
    await m.goto(APP);
    await signIn(m, 'mover');
    await m.waitForSelector('#p-home h1');
    await go(m, 'payments');
    await sql("update public.memberships set role = 'operator' where email = $1", [mail('mover')]);
    await news(m);
    await m.waitForFunction(() => !location.pathname.startsWith('/payments'));
    await settle(m);
    await m.click('#pnav [data-page=menu]');
    await m.waitForSelector('#p-menu h1');
    assert.equal(await m.locator('#p-menu [data-page=payments], #p-menu [data-page=buyers], #p-menu [data-page=harvest]').count(), 0);
    const kept = await m.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('giling:data:')).map(([, v]) => v).join());
    assert.ok(kept.length && !/price_per_kg":\d|total_rp":\d/.test(kept), 'no price is left on the phone');
    await m.context().close();
  });
}
