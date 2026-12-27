// The computer design, with the sample company: the overview, the keyboard, recording, every menu, and a narrow window.
import assert from 'node:assert/strict';
import { add, close, go, keys, next, save, see, settle, sheet, shot, signUp, step, text } from './helpers.mjs';
import { computer } from './people.mjs';

export default async function onAComputer() {
  const w = await computer();
  await step('computer: the sample company', async () => {
    await signUp(w, 'demo');
    await w.click('[data-demo]');
    await w.waitForSelector('#wm h1', { timeout: 60000 });
    await settle(w);
    const words = await text(w, '#wm');
    for (const part of [/Indramayu/, /Untung 7 hari/, /Petani terbaik/, /Pajak bulan ini/, /2 truk antre/]) assert.match(words, part);
    await shot(w, '40-web-overview');
    await w.locator('#wm').evaluate((e) => e.scrollTo(0, 900));
    await settle(w, 500);
    await shot(w, '41-web-overview-2');
  });
  await step('computer: the keyboard opens a mill, then the calculator', async () => {
    await w.keyboard.press('1');
    await see(w, '#wm .crumb', /Indramayu/);
    await shot(w, '42-web-mill');
    await w.keyboard.press('u');
    await see(w, '#wm h1', /Beli atau tunggu/);
    await shot(w, '43-web-margin');
  });
  await step('computer: a mill opens from the table, by mouse and by Enter', async () => {
    await go(w, 'home');
    await w.locator('#wm tr[data-wmill]').nth(1).click();
    await w.waitForURL(/\/mill\?id=/);
    const second = w.url();
    await go(w, 'home');
    await w.locator('#wm tr[data-wmill]').first().press('Enter');
    await w.waitForURL((url) => url.pathname === '/mill' && url.href !== second);
  });
  await step('computer: record a sale from the side button', async () => {
    await add(w, 'sell');
    await sheet(w).locator('[data-fw]').first().click();
    await next(w);
    await keys(w, '500');
    await next(w);
    await next(w);
    await shot(w, '44-web-sell-check');
    await save(w);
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
  await step('computer: the menu lights up the page that is open', async () => {
    for (const page of ['alerts', 'settings', 'approvals']) {
      await go(w, page);
      assert.deepEqual(await w.locator('#wside [aria-current=page]').evaluateAll((all) => all.map((e) => e.dataset.page)), [page]);
    }
  });
  await step('a phone-sized window shows the same company in the phone design', async () => {
    await go(w, 'home');
    await w.setViewportSize({ width: 412, height: 915 });
    await w.waitForSelector('#p-home h1');
    assert.equal(await w.locator('#W').count(), 0);
    // The mills are cards to swipe through; a dot below them brings its card to the front.
    await w.locator('[data-cdot="1"]').click();
    await w.waitForSelector('[data-cdot="1"][aria-pressed=true]');
    await shot(w, '46-phone-sample-home');
    await w.setViewportSize({ width: 1440, height: 900 });
    await w.waitForSelector('#wm h1');
  });
}
