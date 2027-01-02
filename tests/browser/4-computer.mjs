// The computer design, with the sample company: the overview, the keyboard, recording, every menu, and a narrow window.
import assert from 'node:assert/strict';
import { add, close, go, keys, mail, next, save, see, settle, sheet, shot, signUp, step, submit, text } from './helpers.mjs';
import { computer, operatorsPhone } from './people.mjs';

export default async function onAComputer() {
  const w = await computer();
  await step('computer: the sample company', async () => {
    await signUp(w, 'demo');
    await w.click('[data-demo]');
    await w.waitForSelector('#wm h1', { timeout: 60000 });
    await settle(w);
    const words = await text(w, '#wm');
    for (const part of [/Karawang/, /Cuaca jemur/, /Kalender untung/, /Petani terbaik/, /Pajak bulan ini/, /2 truk antre/]) assert.match(words, part);
    await shot(w, '40-web-overview');
    await w.locator('#wm').evaluate((e) => e.scrollTo(0, 900));
    await settle(w, 500);
    await shot(w, '41-web-overview-2');
  });
  await step('computer: the words in the price chart are as small as on the phone, and its line is drawn to the end', async () => {
    const chart = w.locator('#wm [role=img]', { has: w.locator('.ln') }).filter({ hasText: 'HPP' });
    await chart.scrollIntoViewIfNeeded();
    const sizes = await chart.locator('span, small, text').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().height)));
    assert.ok(sizes.length >= 4 && Math.max(...sizes) <= 20, `the words are ${sizes.join(', ')} pixels high`);
    await settle(w, 2400);
    await shot(w, '41-web-price-chart');
  });
  await step('computer: the alert about an order opens the orders', async () => {
    await go(w, 'alerts');
    await w.locator('#wm .row', { hasText: /^Pesanan / }).first().locator('[data-page=orders]').click();
    await see(w, '#wm h1', /Pesanan/);
    await go(w, 'home');
  });
  await step('computer: the keyboard opens a mill, then the calculator', async () => {
    await w.keyboard.press('1');
    await see(w, '#wm .crumb', /Karawang/);
    await shot(w, '42-web-mill');
    await w.keyboard.press('u');
    await see(w, '#wm h1', /Beli atau tunggu/);
    await shot(w, '43-web-margin');
  });
  await step('computer: a second mill, all mills on one page, and a mill opens from the table by mouse and by Enter', async () => {
    assert.equal(await w.locator('#wside [data-page=overview]').count(), 0, 'with one mill there is nothing to put together');
    await w.click('#wside [data-millswitch]');
    await w.click('#wside [data-newmill]');
    await submit(w, 'newmill', { name: 'Cabang', capacity_t_day: '10' });
    await see(w, '#wside [data-millswitch]', /Cabang/);
    const row = (name) => w.locator('#wm tr[data-wmill]', { hasText: name });
    await go(w, 'overview');
    await row('Karawang').click();
    await see(w, '#wm h1', /Karawang/);
    await go(w, 'overview');
    await row('Cabang').press('Enter');
    await see(w, '#wm h1', /Cabang/);
    assert.doesNotMatch(await text(w, '#wm'), /truk antre\s+paling/, 'the trucks of the other mill are not here');
    await go(w, 'farmers');
    assert.equal(await w.locator('#wm [data-farmer]').count(), 0, 'and its farmers neither');
    await w.click('#wside [data-millswitch]');
    await w.locator('#wside .mills [data-wmill]', { hasText: 'Karawang' }).click();
    assert.ok(await w.locator('#wm [data-farmer]').count() > 5, 'the page stays open, now of the other mill');
  });
  await step('computer: record a sale from the side button', async () => {
    await add(w, 'sell');
    await sheet(w).locator('[data-fw]').first().click();
    await next(w);
    await keys(w, '500');
    await next(w);
    await next(w);
    await shot(w, '44-web-sell-check');
    await w.emulateMedia({ reducedMotion: 'reduce' }); // a phone or computer set to show less movement
    await save(w);
    const drawn = await sheet(w).locator('.okc svg :is(circle, path)').evaluateAll((all) => all.map((e) => getComputedStyle(e)).map((s) => [s.strokeDashoffset, s.strokeDasharray]));
    assert.ok(drawn.length > 2 && drawn.every(([hidden]) => parseFloat(hidden) === 0), `the tick is there without moving: ${drawn.join(' | ')}`);
    assert.ok(drawn.slice(2).every(([, dashes]) => dashes === 'none'), 'and the icons on the buttons are whole');
    await shot(w, '44-web-saved');
    await w.emulateMedia({ reducedMotion: 'no-preference' });
    await close(w);
  });
  await step('computer: letters open payments and history', async () => {
    await w.locator('#wm').click({ position: { x: 5, y: 300 } });
    await w.keyboard.press('b');
    await see(w, '#wm', /Belum dibayar ke petani/);
    await w.keyboard.press('r');
    await see(w, '#wm h1', /Riwayat/);
    await w.click('#wm [data-hkind=sales]');
    await w.waitForSelector('#wm [data-hkind=sales][aria-pressed=true]');
    assert.match(await text(w, '#wm'), /Penjualan/);
    await shot(w, '45-web-history');
  });
  await step('computer: every line of the menu opens its page, and only that line lights up', async () => {
    const lines = (where) => w.locator(`#wside a${where}`).evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    const all = await lines('');
    assert.equal(new Set(all).size, all.length, 'no page is in the menu twice');
    for (const name of ['', 'overview', 'reports', 'farmers', 'mill', 'books', 'alerts', 'warnings', 'history', 'settings/stock', 'changes', 'payments', 'expenses', 'cash', 'advances', 'margin', 'orders', 'approvals', 'permits', 'tax', 'settings']) assert.ok(all.includes(`/${name}`), `/${name} is in the menu`);
    for (const line of all) {
      await w.locator(`#wside a[href="${line}"]`).click();
      await w.waitForURL((url) => url.pathname + url.search === line);
      await w.waitForSelector(`#wside a[href="${line}"][aria-current=page]`);
      assert.deepEqual(await lines('[aria-current=page]'), [line]);
    }
    await go(w, 'team'); // it has no line of its own, so the one above it lights up
    assert.deepEqual(await lines('[aria-current=page]'), ['/settings']);
    await shot(w, '47-web-menu');
  });
  await step('computer: the menu in English, and the owner adds a mill from it', async () => {
    await w.click('#wside [data-lang=en]');
    await see(w, '#wside', /Records & stock/);
    await w.click('#wside [data-lang=id]');
    await see(w, '#wside', /Catatan & stok/);
    await w.click('#wside [data-millswitch]');
    await w.click('#wside [data-newmill]');
    await sheet(w).locator('form[data-form=newmill]').waitFor();
    await close(w);
  });
  await step('the operator of the sample mill sees the same stock as the owner, and no money', async () => {
    await go(w, 'team');
    await submit(w, 'member', { email: mail('operator'), role: 'operator' });
    await see(w, '#wm', mail('operator'));
    const o = await operatorsPhone();
    await signUp(o, 'operator');
    await o.waitForSelector('#p-home h1.ttl');
    await settle(o);
    assert.doesNotMatch(await text(o, '#p-home'), /Gabah masuk/, 'no zero for paddy they may not see');
    await shot(o, '48-phone-operator-home');
    await o.click('#p-home .mc');
    await go(w, 'mill');
    const stock = await text(w, '#wm .legend');
    assert.equal(await text(o, '#p-mill .legend'), stock);
    assert.doesNotMatch(stock, /[−-]/, 'nothing is below zero');
    assert.equal(await o.locator('#p-mill .flowsvg .vx').count(), 3, 'paddy, milling and rice, no zeros for what came in and went out');
    assert.doesNotMatch(await text(o, '#p-mill'), /Rp/);
    await shot(o, '49-phone-operator-mill');
  });
  await step('the operator sees who each order is for, in the list and in the alert', async () => {
    const o = await operatorsPhone(), names = (p, page) => p.locator(`${page} .row .t`).allInnerTexts();
    await go(o, 'orders');
    await go(w, 'orders');
    const theirs = await names(o, '#p-orders');
    assert.ok(theirs.length && theirs.every((name) => /\w/.test(name)), `names: ${theirs.join(', ')}`);
    assert.deepEqual(theirs, await names(w, '#wm'));
    await shot(o, '49-phone-operator-orders');
    await go(o, 'alerts');
    const [alert] = (await names(o, '#p-alerts')).filter((t) => /^Pesanan /.test(t));
    assert.ok(theirs.some((name) => alert.startsWith(`Pesanan ${name} `)), alert);
  });
  await step('a phone-sized window shows the same company in the phone design', async () => {
    await go(w, 'home');
    await w.setViewportSize({ width: 412, height: 915 });
    await w.waitForSelector('#p-home h1');
    assert.equal(await w.locator('#W').count(), 0);
    await shot(w, '46-phone-sample-home');
    await w.setViewportSize({ width: 1440, height: 900 });
    await w.waitForSelector('#wm h1');
  });
}
