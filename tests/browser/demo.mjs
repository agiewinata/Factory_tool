// Checks npm run demo: the whole app with the sample company and no database. Needs npm run demo in another window.
import assert from 'node:assert/strict';
import { APP, go, isPhone, open, runAll, see, step, submit, text } from './helpers.mjs';

const tryIt = (width) => () => step(`${width}px: the demo opens signed in, saves a record and keeps it`, async () => {
  const p = await open(width);
  await p.goto(APP);
  await p.waitForSelector('#p-home h1, #wm h1');
  const page = await isPhone(p) ? '#p-expenses' : '#wm';
  await see(p, 'body', /Indramayu/);
  await go(p, 'expenses');
  await p.click(`${page} [data-form-open=expense]`);
  await submit(p, 'expense', { amount_rp: '123000', note: 'Coba demo' });
  await see(p, `${page} .row`, /Coba demo/);
  await p.reload(); // what someone records in the demo is still there afterwards
  await see(p, `${page} .row`, /Coba demo/);
  assert.match(await text(p, page), /Rp123\.000/);
  await go(p, 'home');
  await see(p, 'body', /Indramayu/);
  await p.context().close();
});

await runAll([tryIt(390), tryIt(1440)]);
