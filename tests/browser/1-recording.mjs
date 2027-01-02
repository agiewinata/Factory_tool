// The owner's phone, a real company: signing up, a truck, buying paddy, milling, selling, no signal.
import assert from 'node:assert/strict';
import { add, clearKeys, close, go, keys, mail, next, save, see, settle, sheet, shot, signUp, step, submit, text } from './helpers.mjs';
import { ownersPhone } from './people.mjs';

export default async function recording() {
  const p = await ownersPhone();
  await step('sign up, confirm the email, and see the start screen', async () => {
    await signUp(p, 'owner');
    await p.waitForSelector('form[data-form=org]');
    const examples = await p.locator('form[data-form=org] [placeholder]').evaluateAll((all) => all.map((e) => e.placeholder));
    assert.deepEqual(examples, ['PB Sumber Rejeki', 'Karawang'], 'the made-up company of the demo');
    await shot(p, '01-phone-setup');
  });
  await step('create a company and its first mill', async () => {
    await submit(p, 'org', { org: 'PB Tes', mill: 'Sukamaju', cap: '30' });
    await p.waitForSelector('#p-home h1.ttl');
    await settle(p);
    await shot(p, '02-phone-home-empty');
    assert.match(await text(p, '#p-home'), /Sukamaju/);
  });
  await step('record a truck at the gate with a new farmer', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('e 1234 ab');
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak Budi');
    await sheet(p).locator('[data-fwnew]').click();
    await shot(p, '03-phone-truck');
    await save(p);
    assert.match(await sheet(p).innerText(), /E 1234 AB/);
    await close(p);
    await settle(p);
    assert.match(await text(p, '#p-home'), /1 truk antre/);
  });
  await step('weigh the truck and buy its paddy', async () => {
    await p.click('[data-weigh]');
    await sheet(p).waitFor();
    assert.equal(await sheet(p).locator('[data-who-input]').inputValue(), 'Pak Budi');
    await next(p);
    await keys(p, '5000');
    assert.equal(await sheet(p).locator('#ro').innerText(), '5.000');
    await next(p);
    await keys(p, '22,4');
    await next(p);
    await clearKeys(p);
    await keys(p, '7600');
    await next(p);
    await sheet(p).locator('[data-extra=deduction]').fill('50');
    await shot(p, '04-phone-buy-check');
    assert.match(await sheet(p).innerText(), /Rp37\.620\.000/); // (5000 - 50) x 7600
    await save(p);
    await close(p);
    await see(p, '#p-home', /Tidak ada truk antre/);
    assert.equal(await p.locator('#ph-i').getAttribute('aria-label'), '5,0 t');
  });
  await step('the buy flow refuses a missing farmer and bad moisture', async () => {
    await add(p, 'buy');
    await next(p);
    assert.match(await sheet(p).locator('.ferr').innerText(), /Isi nama/);
    await sheet(p).locator('[data-who-input]').pressSequentially('Pak');
    await sheet(p).locator('[data-fw]').first().click();
    await next(p);
    await keys(p, '100');
    await next(p);
    await keys(p, '45');
    await next(p);
    assert.match(await sheet(p).locator('.ferr').innerText(), /antara 0 dan 40/);
    await close(p);
  });
  await step('record a milling result', async () => {
    await add(p, 'mill');
    await next(p);
    await keys(p, '3000');
    await next(p);
    await keys(p, '1900');
    assert.match(await sheet(p).innerText(), /63,3%/);
    await next(p);
    await sheet(p).locator('[data-extra=head]').fill('84');
    await sheet(p).locator('[data-extra=bran]').fill('250');
    await shot(p, '05-phone-mill-check');
    await save(p);
    await close(p);
    await settle(p);
  });
  await step('selling more rice than is in stock is refused, then a sale is recorded', async () => {
    await add(p, 'sell');
    await sheet(p).locator('[data-who-input]').pressSequentially('Toko Maju');
    await sheet(p).locator('[data-fwnew]').click();
    await next(p);
    await keys(p, '5000');
    await next(p);
    assert.match(await sheet(p).locator('.ferr').innerText(), /Stok tidak cukup/);
    await clearKeys(p);
    await keys(p, '1000');
    await next(p);
    await clearKeys(p);
    await keys(p, '12900');
    await next(p);
    assert.match(await sheet(p).innerText(), /Rp12\.900\.000/);
    await save(p);
    await close(p);
    await settle(p);
    await shot(p, '06-phone-home-after');
    assert.match(await text(p, '#p-home'), /Kalender untung/);
    assert.equal(await p.locator('#ph-r').getAttribute('aria-label'), '1,9 t');
    assert.notEqual(await p.locator('#ph-p').getAttribute('aria-label'), '–');
  });
  await step('the mill page: stock, money per kg, quality, machines', async () => {
    await p.click('#p-home .mc');
    await p.waitForSelector('#p-mill h1');
    await settle(p);
    const words = await text(p, '#p-mill');
    assert.match(words, /Gabah\s*2,0 t/); // 4950 - 3000
    assert.match(words, /Beras\s*0,9 t/); // 1900 - 1000
    assert.match(words, /Uang per kg/);
    assert.match(words, /84,0%/);
    assert.match(words, /Pemecah kulit/);
    await shot(p, '07-phone-mill');
    await p.locator('#p-mill').evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await shot(p, '08-phone-mill-bottom');
  });
  await step('delete a purchase from the list', async () => {
    assert.equal(await p.locator('#p-mill [data-hide]').count(), 1);
    await p.locator('#p-mill [data-hide]').first().click();
    await p.waitForFunction(() => !document.querySelector('#p-mill [data-hide]'));
    assert.match(await text(p, '#p-mill'), /Gabah\s*[-−]3,0 t/); // 0 - 3000
    await p.click('[data-back]');
    await p.waitForSelector('#p-home h1');
  });
  await step('buy or wait calculator', async () => {
    await go(p, 'margin');
    await p.locator('#calc-s-paddy').fill('9500');
    assert.equal(await text(p, '#calc-v'), 'Tunggu.');
    await shot(p, '09-phone-margin');
  });
  await step('alerts list and marking one done', async () => {
    await go(p, 'alerts');
    await settle(p);
    assert.match(await text(p, '#p-alerts'), /minus/); // stock went below zero after the delete
    await shot(p, '10-phone-alerts');
    const before = await p.locator('#p-alerts [data-done]').count();
    await p.locator('#p-alerts [data-done]').first().click();
    await settle(p);
    assert.equal(await p.locator('#p-alerts [data-done]').count(), before - 1);
  });
  await step('settings, each on its own page: counting stock, tax, team, mill location', async () => {
    await go(p, 'stock');
    assert.match(await text(p, '#p-stock [data-known]'), /Menurut catatan: [-−]3\.000 kg/);
    await p.fill('#p-stock [name=kg]', '10000');
    await see(p, '#p-stock [data-known]', /Selisih dengan catatan: \+13\.000 kg/);
    await submit(p, 'adjust', { kg: '10000', note: 'Stok awal' });
    await see(p, '#toast', /disamakan dengan hitungan/);
    await see(p, '#p-stock [data-known]', /Menurut catatan: 10\.000 kg/); // what was counted, not 10.000 more than before
    await go(p, 'tax');
    await submit(p, 'tax', { regime: 'normal', pph25_monthly: '5000000' });
    await see(p, '#p-tax', /Rp5,0 jt/);
    await go(p, 'team');
    await submit(p, 'member', { email: mail('clerk'), role: 'clerk', mill_id: { index: 0 } });
    await see(p, '#p-team', mail('clerk'));
    await go(p, 'mills');
    await submit(p, 'mill', { lat: '-6.4', lon: '107.95' });
    await settle(p);
    await shot(p, '11-phone-mill-settings');
    await go(p, 'home');
    await settle(p);
    const home = await text(p, '#p-home');
    assert.match(home, /Pajak bulan ini/);
    assert.match(home, /Rp5,0 jt/);
    assert.match(home, /31°[\s\S]*Cerah berawan[\s\S]*(Jemur sampai 15\.00|Jemur dari|Belum bisa jemur)/);
    await p.locator('#p-home').evaluate((e) => e.scrollTo(0, 1400));
    await shot(p, '12-phone-home-scrolled');
  });
  await step('no signal: a purchase waits on the phone, then sends itself', async () => {
    await p.context().setOffline(true);
    await p.evaluate(() => dispatchEvent(new Event('offline')));
    await add(p, 'buy');
    await sheet(p).locator('[data-who-input]').pressSequentially('Bu Ani');
    await sheet(p).locator('[data-fwnew]').click();
    await next(p);
    await keys(p, '2000');
    await next(p);
    await keys(p, '20');
    await next(p);
    assert.equal(await sheet(p).locator('#ro').innerText(), '0', 'the only purchase was deleted, so no price is made up');
    await keys(p, '7600');
    await next(p);
    await save(p);
    await close(p);
    await see(p, '#p-home', /2 catatan belum terkirim/);
    await shot(p, '13-phone-offline');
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
    await see(p, '#p-home', /Profit today/);
    await shot(p, '14-phone-english');
    await p.click('#p-home [data-lang=id]');
  });
  await step('settings being typed are not wiped by the background refresh', async () => {
    await go(p, 'tax');
    const box = p.locator('form[data-form=tax] input[name=pph21_monthly]');
    await box.fill('1234567');
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForTimeout(2000);
    assert.equal(await box.inputValue(), '1234567');
    await go(p, 'home');
  });
  await step('a truck that left can be deleted from the gate list', async () => {
    await add(p, 'truck');
    await sheet(p).locator('[data-plate]').fill('B 9 ZZ');
    await save(p);
    await close(p);
    await see(p, '#p-home', /B 9 ZZ/);
    await settle(p);
    await p.locator('#p-home .gx').first().click();
    await p.waitForFunction(() => !/B 9 ZZ/.test(document.querySelector('#p-home').innerText));
  });
  await step('a sale typed wrongly can be deleted from today\'s list', async () => {
    const cross = '#p-home .tl [data-hide^="sales:"]';
    assert.equal(await p.locator(cross).count(), 1);
    await p.locator(cross).click();
    await p.waitForFunction((x) => !document.querySelector(x), cross);
    assert.doesNotMatch(await text(p, '#p-home .tl'), /Toko Maju/);
  });
}
