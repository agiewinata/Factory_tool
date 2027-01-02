// Every page at its own address, on a phone and on a computer: opening it directly, refresh, back, one column,
// addresses that do not exist, and pages that someone may not open.
import assert from 'node:assert/strict';
import { PAGES } from '../../src/lib/pages.ts';
import { APP, go, settle, shot, step } from './helpers.mjs';
import { layoutProblems } from './layout.mjs';
import { clerksPhone, computer } from './people.mjs';

const pathOf = (p) => new URL(p.url()).pathname;

export default async function pages() {
  const w = await computer(), c = await clerksPhone();
  const titles = new Set();
  for (const [size, width, height] of [['computer', 1440, 900], ['small computer', 1040, 800], ['phone', 390, 844]]) {
    await step(`every page opens at its own address on a ${size}, ${size === 'phone' ? 'and fits the screen' : 'with everything in one column'}`, async () => {
      await w.setViewportSize({ width, height });
      const wrong = [];
      for (const [name, { path }] of Object.entries(PAGES)) {
        await w.goto(APP + path);
        await w.locator(size === 'phone' ? `#p-${name} h1` : '#wm h1').first().waitFor();
        await settle(w, 700);
        assert.equal(pathOf(w), path);
        titles.add(await w.title());
        wrong.push(...(await layoutProblems(w)).map((what) => `${path}: ${what}`));
        await shot(w, `5-${size.replace(' ', '-')}-${name}`);
      }
      assert.deepEqual(wrong, []);
    });
  }
  await step('the measuring itself notices two tiles next to each other', async () => {
    await w.setViewportSize({ width: 1440, height: 900 });
    await w.goto(APP);
    await w.waitForSelector('#wm .kpis');
    await w.addStyleTag({ content: '.kpis{grid-template-columns:1fr 1fr!important}' });
    assert.match((await layoutProblems(w)).join(), /kpis/);
    await w.setViewportSize({ width: 390, height: 844 });
    await w.waitForSelector('#p-home h1');
  });
  await step('every page has a name of its own', () => assert.equal(titles.size, Object.keys(PAGES).length, [...titles].join(', ')));
  await step('back and forward go through the pages, and a refresh stays on the page', async () => {
    await go(w, 'home');
    await go(w, 'expenses');
    await go(w, 'team');
    await w.goBack();
    await w.waitForSelector('#p-settings h1');
    await w.goBack();
    await w.waitForSelector('#p-menu h1');
    await w.goBack();
    await w.waitForSelector('#p-expenses h1');
    await w.reload();
    await w.waitForSelector('#p-expenses h1');
    await w.goForward();
    await w.waitForSelector('#p-menu h1');
  });
  await step('the back arrow of a page that was opened directly goes to the page above it', async () => {
    const p = await w.context().newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${APP}/settings/team`);
    await p.locator('#p-team [data-back]').click();
    await p.waitForURL(`${APP}/settings`);
    await p.close();
  });
  await step('an address that does not exist says so, with the menu still there', async () => {
    await w.goto(`${APP}/tidak-ada`);
    await w.getByText('Halaman ini tidak ada').waitFor();
    await go(w, 'home');
  });
  await step('a page someone may not open sends them to the first page', async () => {
    for (const path of ['/overview', '/books', '/payments', '/margin', '/approvals', '/settings/team', '/settings/backup', '/tax', '/harvest', '/buyers', '/bank', '/drying', '/quality', '/settings/devices', '/settings/import']) {
      await c.goto(APP + path);
      await c.waitForURL(`${APP}/`);
      await c.waitForSelector('#p-home h1');
    }
  });
}
