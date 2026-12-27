// The owner's phone: receipts, what is owed, history, the backup, expenses, advances, orders, the daily report and the printer.
import assert from 'node:assert/strict';
import { add, APP, buyUntilCheck, clearKeys, close, downloadExcel, go, keys, next, open, save, see, settle, sheet, shot, signIn, step, submit, text, waText } from './helpers.mjs';
import { ownersPhone } from './people.mjs';

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

export default async function money() {
  const p = await ownersPhone();
  await step('a purchase receipt goes to the new farmer\'s WhatsApp number', async () => {
    await go(p, 'home');
    await add(p, 'buy');
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak Wahyu');
    await sheet(p).locator('[data-fwnew]').click();
    await sheet(p).locator('[data-phone]').fill('0812-3456-7890');
    await next(p);
    await keys(p, '1200');
    await next(p);
    await keys(p, '21');
    await next(p);
    await next(p);
    await save(p);
    const link = sheet(p).locator('a.wa');
    assert.match(await link.getAttribute('href'), /^https:\/\/wa\.me\/6281234567890\?text=/);
    const words = await waText(link);
    assert.match(words, /Nota pembelian gabah/);
    assert.match(words, /Pak Wahyu/);
    assert.match(words, /Berat bersih: 1\.200 kg/);
    await shot(p, '20-phone-receipt');
    await close(p);
    await settle(p);
  });
  await step('payments: what is owed shows on home, and a receipt can be marked paid', async () => {
    assert.match(await text(p, '#p-home'), /Uang belum lunas/);
    await p.locator('#p-home [data-page=payments]').first().click();
    await p.waitForSelector('#p-payments h1.ttl');
    await settle(p);
    await shot(p, '21-phone-payments');
    const unpaid = p.locator('#p-payments [data-pay^="paddy_purchases:"]');
    const before = await unpaid.count();
    assert.ok(before >= 2, 'two unpaid purchases');
    assert.match(await text(p, '#p-payments'), /Pak Wahyu/);
    await unpaid.first().click();
    await p.waitForFunction((n) => document.querySelectorAll('#p-payments [data-pay^="paddy_purchases:"]').length === n, before - 1);
    await p.click('#p-payments [data-back]');
    await p.waitForSelector('#p-home h1');
  });
  await step('history lists records and downloads an Excel file that opens', async () => {
    await go(p, 'history');
    await settle(p);
    await shot(p, '22-phone-history');
    const words = await text(p, '#p-history');
    assert.match(words, /Pak Wahyu/);
    assert.match(words, /Lunas/);
    const { name, sheets } = await downloadExcel(p, '#p-history [data-xlsx]', 'history');
    assert.match(name, /^giling-pembelian-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const [rows] = Object.values(sheets);
    assert.equal(rows[0][3], 'Petani');
    assert.ok(rows.some((r) => r[3] === 'Pak Wahyu' && r[6] === 1200 && r[9] === 1200 * r[8]));
    await p.click('#p-history [data-hkind=runs]');
    await p.click('#p-history [data-hper=month]');
    await settle(p);
    assert.match(await text(p, '#p-history'), /Rendemen/);
    await p.click('#p-history [data-back]');
    await p.waitForSelector('#p-menu h1');
  });
  await step('backup: the owner downloads every record, deleted ones too, as one Excel file', async () => {
    await go(p, 'backup');
    const { name, sheets } = await downloadExcel(p, '#p-backup [data-backup]', 'backup');
    assert.match(name, /^giling-cadangan-pb-tes-\d{4}-\d{2}-\d{2}\.xlsx$/);
    for (const title of ['Info', 'organizations', 'mills', 'farmers', 'paddy_purchases', 'milling_runs', 'sales', 'machines', 'memberships']) assert.ok(sheets[title], `sheet ${title}`);
    const [heads, ...purchases] = sheets.paddy_purchases;
    assert.ok(purchases.length > 1, 'purchases are in the backup');
    assert.ok(purchases.some((r) => r[heads.indexOf('deleted_at')]), 'the deleted purchase is in the backup too');
    assert.ok(sheets.farmers.some((r) => r.includes('Pak Wahyu')));
    assert.equal(sheets.organizations[1][sheets.organizations[0].indexOf('name')], 'PB Tes');
  });
  await step('privacy: a farmer\'s phone number and village can be erased, and the notice and guide open', async () => {
    await go(p, 'people');
    assert.match(await text(p, '#p-people'), /Minta izin|Data pribadi/);
    const erase = p.locator('#p-people [data-unpd]');
    await p.locator('#p-people [data-unpd^="farmers:"]').first().waitFor();
    const before = await erase.count();
    await p.locator('#p-people [data-unpd^="farmers:"]').first().click();
    await p.waitForFunction((n) => document.querySelectorAll('#p-people [data-unpd]').length === n, before - 1);
    await go(p, 'settings');
    assert.equal(await p.locator('#p-settings a[href="/privasi.html"]').count(), 1);
    const reader = await open();
    await reader.goto(`${APP}/privasi.html`);
    assert.match(await text(reader, 'main'), /UU No\. 27 Tahun 2022/);
    await reader.goto(`${APP}/panduan.html`);
    assert.match(await text(reader, 'main'), /Tidak ada sinyal/);
    await reader.context().close();
  });
  await step('expenses: recording diesel makes profit use the real milling cost', async () => {
    await go(p, 'expenses');
    assert.match(await text(p, '#p-expenses'), /masih memakai biaya giling di Pengaturan/);
    await submit(p, 'expense', { kind: 'diesel', amount_rp: '500000', note: '200 liter' });
    await see(p, '#p-expenses .row', /200 liter/);
    const words = await text(p, '#p-expenses');
    assert.match(words, /Solar/);
    assert.match(words, /Rp500\.000/);
    assert.match(words, /biaya giling nyata/);
    await shot(p, '23-phone-expenses');
  });
  await step('advances: lend to a farmer, the next purchase takes it off, and the receipt shows it', async () => {
    await go(p, 'advances');
    await submit(p, 'advance', { farmer: 'Pak Wahyu', amount_rp: '1000000' });
    await see(p, '#p-advances', /Pak Wahyu[\s\S]*Rp1\.000\.000/);
    await shot(p, '24-phone-advances');
    await go(p, 'home');
    await buyUntilCheck(p, { farmer: 'Pak Wahyu', known: true, kg: '100', moisture: '20', price: '7000' });
    let words = await sheet(p).innerText();
    assert.match(words, /Sisa kasbon[\s\S]*Rp1\.000\.000/);
    assert.match(words, /Potong kasbon[\s\S]*Rp700\.000/, 'never more than the purchase');
    assert.match(words, /Dibayar[\s\S]*Rp0/);
    await sheet(p).locator('[data-extra=advance]').fill('200000');
    words = await sheet(p).innerText();
    assert.match(words, /Dibayar[\s\S]*Rp500\.000/);
    await shot(p, '25-phone-buy-advance');
    await save(p);
    const receipt = await waText(sheet(p).locator('[data-receipt] a.wa'));
    assert.match(receipt, /Potong kasbon: Rp200\.000/);
    assert.match(receipt, /\*Dibayar: Rp500\.000\*/);
    assert.match(receipt, /Sisa kasbon: Rp800\.000/);
    await close(p);
    await go(p, 'advances');
    await see(p, '#p-advances', /Pak Wahyu[\s\S]*Rp800\.000/);
  });
  await step('advances: paid back in cash, never more than what is left', async () => {
    await p.click('#p-advances [data-repay]');
    const amount = p.locator('form[data-form=repay] input[name=amount_rp]');
    assert.equal(await amount.inputValue(), '800000', 'the full amount is filled in');
    await amount.fill('900000');
    assert.equal(await amount.evaluate((e) => e.checkValidity()), false, 'more than is owed cannot be sent');
    await submit(p, 'repay', { amount_rp: '800000' });
    await see(p, '#p-advances', /Tidak ada petani yang masih punya kasbon/);
    // What the farmer is owed for the purchase is only the part not kept back.
    await go(p, 'payments');
    assert.match(await text(p, '#p-payments'), /Pak Wahyu[\s\S]*Rp500\.000/);
  });
  await step('orders: a sale counts against its order, and what is left shows', async () => {
    await go(p, 'orders');
    await submit(p, 'order', { buyer: 'CV Pesan Dulu', kg: '100', price_per_kg: '12500', due_on: today() });
    await see(p, '#p-orders', /CV Pesan Dulu[\s\S]*100 kg/);
    assert.match(await text(p, '#p-orders'), /hari ini/);
    await go(p, 'home');
    await add(p, 'sell');
    await sheet(p).locator('[data-who-input]').pressSequentially('CV Pesan Dulu');
    await sheet(p).locator('[data-fw]').first().click();
    await next(p);
    await keys(p, '40');
    await next(p);
    await clearKeys(p);
    await keys(p, '12500');
    await next(p);
    assert.notEqual(await sheet(p).locator('select[data-forder]').inputValue(), '', 'the open order is picked by itself');
    await save(p);
    await close(p);
    await go(p, 'orders');
    await see(p, '#p-orders', /CV Pesan Dulu[\s\S]*60 kg/);
    assert.match(await text(p, '#p-orders'), /40 dari 100 kg terkirim/);
    await shot(p, '26-phone-orders');
    await p.click('#p-orders [data-closeorder]');
    await see(p, '#p-orders', /Sudah selesai/);
    assert.match(await text(p, '#p-orders'), /Tidak ada pesanan yang berjalan/);
  });
  await step('daily report: today\'s totals go to WhatsApp as one message', async () => {
    await go(p, 'home');
    const link = p.locator('#p-home [data-report]');
    assert.match(await link.getAttribute('href'), /^https:\/\/wa\.me\/\?text=/);
    const words = await waText(link);
    assert.match(words, /\*Laporan harian PB Tes\*/);
    assert.match(words, /Gabah masuk: /);
    assert.match(words, /Pengeluaran: Rp500\.000/);
    assert.match(words, /Belum dibayar ke petani: /);
  });
  await step('printed receipt: the receipt goes to a Bluetooth printer', async () => {
    const q = await open();
    // A pretend printer that keeps what it is sent.
    await q.addInitScript(() => {
      window.__printed = [];
      const paper = { properties: { write: true }, writeValue: async (b) => { window.__printed.push(...new Uint8Array(b.buffer || b)); } };
      const device = { gatt: { connected: false, async connect() { this.connected = true; return this; }, async getPrimaryServices() { return [{ getCharacteristics: async () => [paper] }]; } } };
      Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } });
    });
    await q.goto(APP);
    await signIn(q, 'owner');
    await q.waitForSelector('#p-home h1.ttl');
    await go(q, 'history');
    await q.locator('#p-history [data-print]').first().click();
    await q.waitForFunction(() => window.__printed.length > 50);
    const bytes = await q.evaluate(() => window.__printed);
    const words = Buffer.from(bytes).toString('latin1');
    assert.match(words, /Nota pembelian gabah/);
    assert.match(words, /PB Tes - Haurgeulis/);
    assert.ok(bytes.every((x) => x < 128), 'only plain letters go to the printer');
    await q.context().close();
  });
  await step('what someone else adds and removes shows up by itself, and the totals follow', async () => {
    await go(p, 'expenses');
    const news = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // as when the phone is picked up again
    // Another window with the same login writes to the API, without the page knowing.
    const send = (method, path, body) => p.evaluate(async ([method, path, body]) => {
      const answer = await fetch(`/api/${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!answer.ok) throw new Error(`${path}: ${answer.status} ${await answer.text()}`);
      return answer.json();
    }, [method, path, body]);
    const { org, mill, farmer, buyer } = await p.evaluate(async () => {
      const org = localStorage.getItem('giling:org').replaceAll('"', '');
      const all = await (await fetch(`/api/sync?org=${org}`)).json();
      return { org, mill: all.mills[0].id, farmer: all.farmers.find((f) => f.name === 'Bu Ani').id, buyer: all.buyers[0].id };
    });
    const expense = await send('POST', 'expenses', { mill_id: mill, kind: 'repair', amount_rp: 777, note: 'dari jendela lain' });
    await send('POST', 'advances', { org_id: org, farmer_id: farmer, amount_rp: 4321 });
    const order = await send('POST', 'orders', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 77 });
    await send('POST', 'sales', { mill_id: mill, buyer_id: buyer, item: 'rice', kg: 7, price_per_kg: 1, order_id: order.id });
    await news();
    await see(p, '#p-expenses .row', /dari jendela lain/);
    await send('PATCH', `expenses?id=${expense.id}`, { deleted_at: new Date().toISOString() });
    await news();
    await p.waitForFunction(() => !/dari jendela lain/.test(document.querySelector('#p-expenses').innerText));
    await go(p, 'advances');
    assert.match(await text(p, '#p-advances'), /Bu Ani[\s\S]*Rp4\.321/);
    await go(p, 'orders');
    assert.match(await text(p, '#p-orders'), /7 dari 77 kg terkirim/);
  });
}
