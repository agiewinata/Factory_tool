// The built app on a phone that has no signal: it opens, every page works, and what is recorded is sent later.
// Needs a database, then: npm run build && npm start -- -p 4173, and in another window APP_URL=http://localhost:4173 npm run test:offline
import assert from 'node:assert/strict';
import { PAGES } from '../../src/lib/pages.ts';
import { anyoneMayStart, APP, buyUntilCheck, close, go, open, person, runAll, save, see, settle, signIn, sql, step, submit, text } from './helpers.mjs';

/** The pages about one mill, farmer or buyer: they open from a list and not from a menu. */
const ONE = ['mill', 'farmer', 'buyer'];

await runAll([async () => {
  await anyoneMayStart(true);
  await person('offline');
  let p = await open(390, 844, { offlineCopy: true });
  const context = p.context();
  await step('the first visit puts the app on the phone', async () => {
    await p.goto(APP);
    await signIn(p, 'offline');
    await submit(p, 'org', { org: 'PB Offline', mill: 'Sawah' });
    await p.waitForSelector('#p-home h1');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    await settle(p);
  });
  await context.setOffline(true);
  await step('with no signal the app opens and shows the saved company', async () => {
    await p.reload();
    await p.waitForSelector('#p-home h1');
    assert.match(await text(p, '#p-home'), /PB Offline/);
  });
  await step('with no signal the menus still open every page', async () => {
    for (const name of Object.keys(PAGES)) if (!ONE.includes(name)) await go(p, name);
    await go(p, 'home');
  });
  await step('with no signal every address also opens directly', async () => {
    for (const [name, { path }] of Object.entries(PAGES)) {
      await p.goto(APP + path);
      await p.locator(`#p-${name} h1`).first().waitFor();
    }
  });
  await step('a purchase recorded with no signal survives closing the app, and is sent once there is signal', async () => {
    await go(p, 'home');
    await buyUntilCheck(p, { farmer: 'Pak Jauh', kg: '1000', moisture: '20', price: '7000' });
    await save(p);
    await close(p);
    const again = await context.newPage();
    await p.close();
    p = again;
    await p.goto(`${APP}/payments`);
    await see(p, '#p-payments', /Pak Jauh/);
    assert.equal((await sql("select 1 from public.farmers where name = 'Pak Jauh'")).length, 0);
    await context.setOffline(false);
    await p.evaluate(() => dispatchEvent(new Event('online')));
    await p.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
    const bought = await sql("select p.gross_kg from public.paddy_purchases p join public.farmers f on f.id = p.farmer_id where f.name = 'Pak Jauh'");
    assert.deepEqual(bought.map((b) => Number(b.gross_kg)), [1000], 'saved exactly once');
  });
  await anyoneMayStart(false);
}]);
