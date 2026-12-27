// The owner's phone, a real company: signing up, a truck, buying paddy, milling, selling, putting a mistake right, no signal.
import assert from 'node:assert/strict';
import { add, answer, clearKeys, close, drop, go, keys, mail, next, openForm, pickWho, save, see, settle, sheet, shot, signUp, step, submit, text } from './helpers.mjs';
import { ownersPhone } from './people.mjs';

const error = (p) => sheet(p).locator('.err[role=alert]').filter({ hasText: /\S/ }).first().innerText();

export default async function recording() {
  const p = await ownersPhone();
  await step('sign up, confirm the email, and see the start screen', async () => {
    await signUp(p, 'owner');
    await p.waitForSelector('form[data-form=org]');
    await shot(p, '01-phone-setup');
  });
  await step('create a company and its first mill: the first steps say what to do', async () => {
    await submit(p, 'org', { org: 'PB Tes', mill: 'Haurgeulis', cap: '30' });
    await p.waitForSelector('#p-home h1');
    await settle(p);
    await shot(p, '02-phone-home-empty');
    assert.match(await text(p, '#p-home'), /PB Tes/);
    assert.equal(await p.locator('#p-home .steps li').count(), 3);
  });
  await step('record a truck at the gate with a new farmer, and weigh it right away', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('e 1234 ab');
    await sheet(p).locator('[data-who-input]').fill('Pak Budi');
    await sheet(p).locator('[data-save]').click();
    assert.match(await error(p), /Pilih namanya/, 'a new person is only made on purpose');
    await pickWho(sheet(p), 'Pak Budi');
    await shot(p, '03-phone-truck');
    await save(p);
    assert.match(await sheet(p).innerText(), /E 1234 AB/);
    await close(p);
    await see(p, '#p-home', /1 truk antre/);
    await p.click('[data-weigh]');
    await see(p, '.sheet.on', /Berapa beratnya/); // the farmer of the truck is known, so the first question is the weight
    await keys(p, '5000');
    assert.equal(await sheet(p).locator('#ro').innerText(), '5.000');
    await next(p);
    await keys(p, '22,4');
    await next(p);
    await keys(p, '7600');
    await next(p);
    await sheet(p).locator('[data-extra=deduction]').fill('50');
    await shot(p, '04-phone-buy-check');
    assert.match(await sheet(p).innerText(), /Pak Budi/);
    assert.match(await sheet(p).innerText(), /Rp37\.620\.000/); // (5000 - 50) x 7600
    await save(p);
    await close(p);
    await p.waitForFunction(() => !/truk antre/.test(document.querySelector('#p-home').innerText));
    assert.match(await text(p, '#p-home'), /Gabah masuk 5,0 t/);
  });
  await step('the buy flow waits for a farmer, refuses bad moisture, and the back button goes one step back', async () => {
    await add(p, 'buy');
    assert.equal(await sheet(p).locator('[data-nx]').isDisabled(), true, 'nothing to go on with yet');
    await sheet(p).locator('[data-fw]', { hasText: 'Pak Budi' }).click();
    await keys(p, '100');
    await next(p);
    await keys(p, '45');
    await next(p);
    assert.match(await error(p), /antara 0 dan 40/);
    await p.goBack();
    await see(p, '.sheet.on', /Berapa beratnya/);
    assert.equal(await sheet(p).locator('#ro').innerText(), '100', 'what was typed is still there');
    await close(p);
    assert.match(await answer(p, false), /Buang/);
    assert.equal(await sheet(p).locator('#ro').innerText(), '100', 'no: the record stays open');
    await drop(p);
    assert.equal(new URL(p.url()).pathname, '/');
  });
  await step('what looks like a typing mistake is asked about before saving', async () => {
    await add(p, 'buy');
    await sheet(p).locator('[data-fw]', { hasText: 'Pak Budi' }).click();
    await keys(p, '5000');
    await next(p);
    await keys(p, '22');
    await next(p);
    await keys(p, '76000');
    await next(p);
    await see(p, '.sheet.on .note', /jauh dari biasanya/);
    await see(p, '.sheet.on .note', /Mungkin tercatat dua kali/);
    await shot(p, '05-phone-buy-odd');
    await sheet(p).locator('[data-fixstep="4"]').click();
    await see(p, '.sheet.on', /Berapa harga per kg/);
    await drop(p);
  });
  await step('record a milling result', async () => {
    await add(p, 'mill');
    await sheet(p).locator('[data-fw=""]').click(); // mixed, or not sure
    await keys(p, '3000');
    await next(p);
    await keys(p, '1900');
    await next(p);
    assert.match(await sheet(p).innerText(), /63,3%/);
    await sheet(p).locator('[data-byproducts]').click();
    await sheet(p).locator('[data-extra=head]').fill('84');
    await sheet(p).locator('[data-extra=bran]').fill('250');
    await shot(p, '06-phone-mill-check');
    await save(p);
    await close(p);
    await settle(p);
  });
  await step('selling more rice than is in stock is refused, then a sale is recorded', async () => {
    await add(p, 'sell');
    await pickWho(sheet(p), 'Toko Maju');
    await next(p);
    await keys(p, '5000');
    await next(p);
    assert.match(await error(p), /tidak cukup/);
    await clearKeys(p);
    await keys(p, '1000');
    await next(p);
    await keys(p, '12900');
    await next(p);
    assert.match(await sheet(p).innerText(), /Rp12\.900\.000/);
    await save(p);
    await close(p);
    await settle(p);
    await shot(p, '07-phone-home-after');
    assert.match(await text(p, '#p-home'), /beras keluar 1,9 t/);
    assert.match(await text(p, '#h-profit'), /^Rp[\d.]+$/, 'a profit in full rupiah');
  });
  await step('the mill page: stock, money per kg, quality, machines', async () => {
    const id = await p.evaluate(async () => (await (await fetch(`/api/sync?org=${JSON.parse(localStorage.getItem('giling:org'))}`)).json()).mills[0].id);
    await p.goto(`${new URL(p.url()).origin}/mill?id=${id}`);
    await see(p, '#p-mill h1', /Haurgeulis/);
    await settle(p);
    const words = await text(p, '#p-mill');
    assert.match(words, /Gabah\s*1\.950 kg/); // 4950 - 3000
    assert.match(words, /Beras\s*900 kg/); // 1900 - 1000
    assert.match(words, /Untung tiap kg beras/);
    assert.match(words, /84,0%/);
    assert.match(words, /Pemecah kulit/);
    await shot(p, '08-phone-mill');
    await p.locator('#p-mill').evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await shot(p, '09-phone-mill-bottom');
  });
  await step('open a purchase, put its weight right, and the old one is gone', async () => {
    await p.locator('#p-mill [data-row^="paddy_purchases:"]').click();
    await see(p, '.sheet.on', /Pembelian gabah/);
    await shot(p, '10-phone-record');
    await sheet(p).locator('[data-fix]').click();
    await see(p, '.sheet.on', /Cek dulu/);
    await sheet(p).locator('[data-extra=deduction]').fill('150');
    assert.match(await sheet(p).innerText(), /Rp36\.860\.000/); // (5000 - 150) x 7600
    await save(p);
    await close(p);
    await see(p, '#p-mill', /Gabah\s*1\.850 kg/);
    assert.equal(await p.locator('#p-mill [data-row^="paddy_purchases:"]').count(), 1);
  });
  await step('delete a purchase: the app asks about this one by name first, and it can be taken back', async () => {
    const row = p.locator('#p-mill [data-row^="paddy_purchases:"]');
    const remove = async () => {
      await row.click();
      await sheet(p).locator('[data-hide]').click();
      assert.match(await answer(p), /Hapus .*Pak Budi/);
      await row.waitFor({ state: 'detached' });
    };
    await remove();
    await p.click('#toast [data-undo]');
    await row.waitFor();
    await see(p, '#p-mill', /Gabah\s*1\.850 kg/);
    await remove();
    assert.match(await text(p, '#p-mill'), /Gabah\s*[-−]3\.000 kg/); // 0 - 3000
    await p.click('#p-mill [data-back]');
    await p.waitForSelector('#p-home h1');
  });
  await step('the highest price to buy paddy for', async () => {
    await go(p, 'margin');
    assert.match(await text(p, '#p-margin'), /hanya contoh/, 'without a purchase the numbers are an example, and it says so');
    assert.equal(await p.locator('#calc-v').count(), 0, 'and no advice on numbers that nobody recorded');
    await p.fill('#calc-o-paddy', '9500');
    assert.equal(await p.locator('#calc-s-paddy').inputValue(), '9500', 'the slider follows what is typed');
    assert.match(await text(p, '#calc-g'), /rugi/);
    await shot(p, '11-phone-margin');
  });
  await step('alerts: each has a button for what to do, and "checked" can be taken back', async () => {
    await go(p, 'alerts');
    await settle(p);
    assert.match(await text(p, '#p-alerts'), /kurang dari nol/); // stock went below zero after the delete
    await shot(p, '12-phone-alerts');
    const alerts = p.locator('#p-alerts [data-done]'), before = await alerts.count();
    await alerts.first().click();
    await p.waitForFunction((n) => document.querySelectorAll('#p-alerts [data-done]').length === n, before - 1);
    await p.click('#toast [data-undo]');
    await p.waitForFunction((n) => document.querySelectorAll('#p-alerts [data-done]').length === n, before);
    await p.locator('#p-alerts [data-do=negStock]').click();
    await sheet(p).locator('form[data-form=adjust]').waitFor();
    await submit(p, 'adjust', { kg: '10000', note: 'Stok awal' }); // what is really there: the app works out the difference
    await see(p, '#toast', /\S/);
    await p.waitForFunction(() => !document.querySelector('#p-alerts [data-do=negStock]'));
    await go(p, 'stock');
    await see(p, '#p-stock', /Gabah\s*10\.000 kg/);
    assert.match(await text(p, '#p-stock'), /\+13\.000 kg/);
  });
  await step('settings, each on its own page: tax, team, mill location, bigger letters', async () => {
    await go(p, 'tax');
    await submit(p, 'tax', { regime: 'normal', pph25_monthly: '5000000' });
    await see(p, '#p-tax', /Rp5\.000\.000/);
    await go(p, 'team');
    await p.click('[data-form-open=invite]');
    await submit(p, 'member', { name: 'Bu Kasir', email: mail('clerk'), role: 'clerk' });
    await see(p, '.sheet.on [data-invite]', /WhatsApp/);
    await close(p);
    await see(p, '#p-team', /Bu Kasir/);
    await go(p, 'mills');
    await p.locator('#p-mills details summary').first().click();
    await submit(p, 'mill', { lat: '-6.4', lon: '107.95' });
    await see(p, '#toast', /Disimpan/);
    await shot(p, '13-phone-mill-settings');
    await go(p, 'settings');
    await p.click('[data-big=big]');
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).fontSize), '19px');
    await shot(p, '14-phone-big-letters');
    await p.click('[data-big=normal]');
    await go(p, 'home');
    await see(p, '#p-home', /Jemur sampai|Kering 12 jam|Hujan mungkin/);
  });
  await step('no signal: a purchase waits on the phone, then sends itself', async () => {
    await p.context().setOffline(true);
    await p.evaluate(() => dispatchEvent(new Event('offline')));
    await add(p, 'buy');
    await pickWho(sheet(p), 'Bu Ani');
    await next(p);
    await keys(p, '2000');
    await next(p);
    await keys(p, '20');
    await next(p);
    await keys(p, '7500');
    await next(p);
    await save(p);
    await close(p);
    await see(p, '#p-home', /2 catatan belum terkirim/);
    await shot(p, '15-phone-offline');
    await p.context().setOffline(false);
    await p.evaluate(() => dispatchEvent(new Event('online')));
    await p.waitForFunction(() => !/belum terkirim/.test(document.querySelector('#p-home').innerText));
    assert.match(await text(p, '#p-home'), /Bu Ani/);
  });
  await step('the same records are there after a reload', async () => {
    await p.reload();
    await see(p, '#p-home', /Bu Ani/);
  });
  await step('English', async () => {
    await p.click('#p-home [data-lang=en]');
    await see(p, '#p-home', /profit today/);
    await shot(p, '16-phone-english');
    await p.click('#p-home [data-lang=id]');
  });
  await step('settings being typed are not wiped by the background refresh', async () => {
    await go(p, 'tax');
    const box = p.locator('form[data-form=tax] input[name=pph21_monthly]');
    await box.fill('1234567');
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForTimeout(2000);
    assert.equal(await box.inputValue(), '1.234.567');
    await go(p, 'home');
  });
  await step('a truck that left can be taken off the gate list', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('B 9 ZZ');
    await save(p);
    await close(p);
    await see(p, '#p-home', /B 9 ZZ/);
    await p.locator('#p-home [data-truckleft]').first().click();
    assert.match(await answer(p), /B 9 ZZ/);
    await p.waitForFunction(() => !/B 9 ZZ/.test(document.querySelector('#p-home').innerText));
  });
  await step('a sale typed wrongly can be deleted from today\'s list', async () => {
    const sale = '#p-home [data-row^="sales:"]';
    assert.equal(await p.locator(sale).count(), 1);
    await p.locator(sale).click();
    await sheet(p).locator('[data-hide]').click();
    await answer(p);
    await p.waitForFunction((x) => !document.querySelector(x), sale);
    assert.doesNotMatch(await text(p, '#p-home'), /Toko Maju/);
  });
  await step('a form says in its own words what is missing', async () => {
    await openForm(p, 'expense');
    await sheet(p).locator('form[data-form=expense] button[type=submit]').click();
    assert.match(await error(p), /\S/);
    await shot(p, '17-phone-form-error');
    await close(p);
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
  });
}
