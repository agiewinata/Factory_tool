// The owner's phone: receipts, paying, history, the backup, expenses, advances, orders, the daily report and the printer.
import assert from 'node:assert/strict';
import { add, answer, APP, buyUntilCheck, close, downloadExcel, go, keys, next, open, openForm, openPerson, payNow, pickWho, save, see, settle, sheet, shot, signIn, step, submit, text, waText } from './helpers.mjs';
import { ownersPhone } from './people.mjs';

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

export default async function money() {
  const p = await ownersPhone();
  await step('a purchase receipt goes to the new farmer\'s WhatsApp number', async () => {
    await go(p, 'home');
    await add(p, 'buy');
    await pickWho(sheet(p), 'Pak Wahyu');
    await sheet(p).locator('[data-phone]').fill('0812-3456-7890');
    await next(p);
    await keys(p, '1200');
    await next(p);
    await keys(p, '21');
    await next(p);
    await keys(p, '7500');
    await next(p);
    await save(p);
    const link = sheet(p).locator('a.wa');
    assert.match(await link.getAttribute('href'), /^https:\/\/wa\.me\/6281234567890\?text=/);
    const words = await waText(link);
    assert.match(words, /Nota pembelian gabah/);
    assert.match(words, /Pak Wahyu/);
    assert.match(words, /Berat bersih: 1\.200 kg/);
    assert.match(words, /Belum dibayar/);
    await shot(p, '20-phone-receipt');
    await close(p);
    await settle(p);
  });
  await step('payments: pay a farmer a part by transfer, then the rest in cash, and take the rest back', async () => {
    assert.match(await text(p, '#p-home'), /Belum dibayar/);
    await p.locator('#p-home [data-page=payments]').first().click();
    await see(p, '#p-payments', /Pak Wahyu/);
    await shot(p, '21-phone-payments');
    assert.ok(await p.locator('#p-payments [data-owes]').count() >= 2, 'two farmers wait for their money');
    await p.locator('#p-payments [data-owes]', { hasText: 'Pak Wahyu' }).click();
    await see(p, '#p-farmer', /Rp9\.000\.000/);
    await p.click('#p-farmer [data-payall]');
    const amount = sheet(p).locator('input[name=amount_rp]');
    await sheet(p).locator('[data-paynow]').click();
    await see(p, '.sheet.on .err', /tunai atau transfer/); // nothing is picked by itself
    await amount.fill('10000000');
    await payNow(p, 'cash');
    await see(p, '.sheet.on .err', /Paling banyak Rp9\.000\.000/);
    await amount.fill('4000000');
    await shot(p, '22-phone-pay');
    await payNow(p, 'transfer');
    await see(p, '#p-farmer', /Rp5\.000\.000/);
    await p.locator('#p-farmer [data-row^="paddy_purchases:"]').first().click();
    await see(p, '.sheet.on', /Rp4\.000\.000[\s\S]*transfer/i);
    const receipt = await waText(sheet(p).locator('a.wa'));
    assert.match(receipt, /Dibayar .*: Rp4\.000\.000, transfer/);
    assert.match(receipt, /Sisa: Rp5\.000\.000/);
    await sheet(p).locator('[data-pay]').click();
    await payNow(p, 'cash');
    await see(p, '#toast', /Lunas/);
    await p.waitForFunction(() => !document.querySelector('#p-farmer [data-payall]'));
    // Paid by mistake: the record says so, and it can be taken back.
    await p.locator('#p-farmer [data-row^="paddy_purchases:"]').first().click();
    await sheet(p).locator('[data-unpay]').click();
    await p.waitForSelector('#p-farmer [data-payall]');
    await close(p).catch(() => {});
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
    await go(p, 'home');
  });
  await step('history: search, periods, and an Excel file that opens', async () => {
    await go(p, 'history');
    await settle(p);
    await shot(p, '23-phone-history');
    await p.fill('#p-history [data-hfind]', 'wahyu');
    await see(p, '#p-history', /Pak Wahyu/);
    assert.doesNotMatch(await text(p, '#p-history'), /Bu Ani/);
    await p.fill('#p-history [data-hfind]', '');
    const { name, sheets } = await downloadExcel(p, '#p-history [data-xlsx]', 'history');
    assert.match(name, /^giling-pembelian-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const [rows] = Object.values(sheets), col = (title) => rows[0].indexOf(title);
    assert.equal(rows[0][3], 'Petani');
    assert.ok(rows.some((r) => r[3] === 'Pak Wahyu' && r[6] === 1200 && r[9] === 1200 * r[8]));
    assert.ok(col('Cara bayar') > 0 && col('Sudah dibayar (Rp)') > 0, rows[0].join());
    assert.ok(rows.some((r) => r[3] === 'Pak Wahyu' && r[col('Sudah dibayar (Rp)')] === 4000000), 'the part that was paid is in the file');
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
    await answer(p);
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
  await step('expenses: recording diesel, in cash or by transfer', async () => {
    await go(p, 'expenses');
    assert.match(await text(p, '#p-expenses'), /biaya giling/i);
    await p.click('#p-expenses [data-form-open=expense]');
    await submit(p, 'expense', { kind: 'diesel', amount_rp: '500000', note: '200 liter' });
    await see(p, '#p-expenses .row', /200 liter/);
    const words = await text(p, '#p-expenses');
    assert.match(words, /Solar/);
    assert.match(words, /Rp500\.000/);
    await shot(p, '24-phone-expenses');
  });
  await step('advances: lend to a farmer, the next purchase takes it off, and the receipt shows it', async () => {
    await openForm(p, 'advance');
    await submit(p, 'advance', { farmer: 'Pak Wahyu', amount_rp: '1000000' });
    await go(p, 'advances');
    await see(p, '#p-advances', /Pak Wahyu[\s\S]*Rp1\.000\.000/);
    await shot(p, '25-phone-advances');
    await go(p, 'home');
    await buyUntilCheck(p, { farmer: 'Pak Wahyu', kg: '100', moisture: '20', price: '7000' });
    let words = await sheet(p).innerText();
    assert.match(words, /Sisa kasbonnya Rp1\.000\.000/);
    assert.match(words, /Potong kasbon\s*−Rp700\.000/, 'never more than the purchase');
    await sheet(p).locator('[data-extra=advance]').fill('200000');
    words = await sheet(p).innerText();
    assert.match(words, /−Rp200\.000[\s\S]*Rp500\.000/);
    await shot(p, '26-phone-buy-advance');
    await save(p);
    const receipt = await waText(sheet(p).locator('[data-receipt] a.wa'));
    assert.match(receipt, /Potong kasbon: Rp200\.000/);
    assert.match(receipt, /\*Harus dibayar: Rp500\.000\*/);
    assert.match(receipt, /Sisa kasbon: Rp800\.000/);
    await close(p);
    await go(p, 'advances');
    await see(p, '#p-advances', /Pak Wahyu[\s\S]*Rp800\.000/);
  });
  await step('advances: paid back in cash, never more than what is left', async () => {
    await openPerson(p, 'farmers', 'Pak Wahyu');
    await p.click('#p-farmer [data-repay]');
    const amount = sheet(p).locator('form[data-form=repay] input[name=amount_rp]');
    assert.equal(await amount.inputValue(), '800.000', 'the full amount is filled in');
    await submit(p, 'repay', { amount_rp: '900000' });
    await see(p, '.sheet.on .err', /Lebih banyak/);
    await submit(p, 'repay', { amount_rp: '800000' });
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
    await go(p, 'advances');
    await p.waitForFunction(() => !document.querySelector('#p-advances [data-owing]'));
    // What the farmer is owed for the purchase is only the part not kept back: 5.000.000 of the first one and 500.000 of this one.
    await go(p, 'payments');
    await see(p, '#p-payments [data-owes]', /Pak Wahyu[\s\S]*Rp5\.500\.000/);
  });
  await step('orders: a sale counts against its order, and what is left shows', async () => {
    await go(p, 'orders');
    await p.click('#p-orders [data-form-open=order]');
    await submit(p, 'order', { buyer: 'CV Pesan Dulu', kg: '100', price_per_kg: '12500', due_on: today() });
    await see(p, '#p-orders', /CV Pesan Dulu[\s\S]*100 kg/);
    assert.match(await text(p, '#p-orders'), /hari ini/);
    await p.locator('#p-orders [data-row^="orders:"]').click();
    await sheet(p).locator('[data-deliver]').click(); // the sale starts with the buyer and the price of the order
    await see(p, '.sheet.on', /Berapa beratnya/);
    await keys(p, '40');
    await next(p);
    if (/harga/i.test(await text(p, '.sheet.on h2'))) await next(p);
    assert.notEqual(await sheet(p).locator('select[data-forder]').inputValue(), '', 'the order is picked by itself');
    assert.match(await sheet(p).innerText(), /Rp12\.500/);
    await save(p);
    await close(p);
    await see(p, '#p-orders', /CV Pesan Dulu[\s\S]*60 kg/);
    await shot(p, '27-phone-orders');
    await p.locator('#p-orders [data-row^="orders:"]').click();
    await see(p, '.sheet.on', /Sudah dikirim\s*40 kg/);
    await sheet(p).locator('[data-closeorder]').click();
    await answer(p);
    await p.waitForFunction(() => !/60 kg/.test(document.querySelector('#p-orders').innerText));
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
    await q.waitForSelector('#p-home h1');
    await go(q, 'history');
    await q.locator('#p-history [data-row]').first().click();
    await sheet(q).locator('[data-print]').click();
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
    assert.match(await text(p, '#p-orders'), /Belum dikirim\s+70 kg/); // 77 ordered, 7 of it gone
    await p.locator('#p-orders .row', { hasText: '70 kg' }).click();
    await see(p, '.sheet.on', /Dipesan\s+77 kg[\s\S]*Sudah dikirim\s+7 kg/);
    await close(p);
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
  });
}
