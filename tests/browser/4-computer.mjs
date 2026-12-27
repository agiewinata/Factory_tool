// The computer design, with the sample company: the first page, recording with the keyboard, every menu, and a narrow window.
import assert from 'node:assert/strict';
import { add, close, go, next, save, see, settle, sheet, shot, signUp, step, text } from './helpers.mjs';
import { computer } from './people.mjs';

export default async function onAComputer() {
  const w = await computer();
  await step('computer: the sample company', async () => {
    await signUp(w, 'demo');
    await w.click('[data-demo]');
    await w.waitForSelector('#wm h1', { timeout: 60000 });
    await see(w, '#wm', /Perlu dicek/);
    await settle(w);
    const words = await text(w, '#wm');
    for (const part of [/Untung hari ini/, /2 truk antre/, /Belum dibayar/, /Catatan hari ini/]) assert.match(words, part);
    await shot(w, '40-web-home');
  });
  await step('computer: the profit of this month, day by day and mill by mill', async () => {
    await go(w, 'profit');
    await w.click('#wm [data-per=month]');
    await see(w, '#p-profit', /Rp/);
    assert.match(await text(w, '#wm'), /Biaya giling/);
    assert.ok(await w.locator('#wm .cal b').count() > 0, 'the calendar has numbers in it');
    await shot(w, '41-web-profit');
  });
  await step('computer: a mill opens from the menu, by mouse and by Enter', async () => {
    await go(w, 'home');
    await w.locator('#wside [data-wmill]').first().click();
    await w.waitForURL(/\/mill\?id=/);
    await see(w, '#wm h1', /Indramayu/);
    await shot(w, '42-web-mill');
    await go(w, 'home');
    await w.locator('#wside [data-wmill]').first().press('Enter');
    await w.waitForURL(/\/mill\?id=/);
  });
  await step('computer: record a sale with the number keys and Enter, without touching the mouse', async () => {
    await add(w, 'sell');
    await sheet(w).locator('[data-fw]').first().click();
    await w.keyboard.type('500');
    assert.equal(await sheet(w).locator('#ro').innerText(), '500');
    await w.keyboard.press('Enter');
    await see(w, '.sheet.on', /Berapa harga/);
    await w.keyboard.press('Enter'); // the last price is fine
    await see(w, '.sheet.on', /Cek dulu/);
    await shot(w, '43-web-sell-check');
    await save(w);
    await close(w);
  });
  await step('computer: Escape goes back, and asks before it throws away what was typed', async () => {
    await add(w, 'buy');
    await sheet(w).locator('[data-fw]').first().click();
    await w.keyboard.type('700');
    await next(w);
    await w.keyboard.press('Escape');
    await w.locator('.ask').waitFor();
    await w.click('.ask [data-yes]');
    await w.locator('.sheet.on').waitFor({ state: 'detached' });
  });
  await step('computer: the menu lights up the page that is open', async () => {
    for (const page of ['alerts', 'payments', 'history', 'settings', 'approvals']) {
      await go(w, page);
      assert.deepEqual(await w.locator('#wside [aria-current=page]').evaluateAll((all) => all.map((e) => e.dataset.page)), [page]);
    }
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
