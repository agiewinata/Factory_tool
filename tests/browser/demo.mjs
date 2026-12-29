// Checks npm run demo: the whole app with the three sample mills and no database. Needs npm run demo in another window.
import assert from 'node:assert/strict';
import { APP, go, isPhone, open, runAll, see, sheet, step, submit, text } from './helpers.mjs';

const start = async (width) => {
  const p = await open(width);
  await p.goto(APP);
  await p.waitForSelector('#p-home h1, #wm h1');
  return p;
};
/** Opens another mill, from the name at the top of the phone or the box in the menu of a computer. */
async function switchTo(p, name) {
  const phone = await isPhone(p);
  await p.locator(phone ? '.on [data-millpick], #p-home [data-millpick]' : '#wside [data-millswitch]').first().click();
  await (phone ? sheet(p) : p.locator('#wside')).locator('[data-wmill]', { hasText: name }).click();
}

const tryIt = (width) => () => step(`${width}px: the demo opens signed in, saves a record and keeps it`, async () => {
  const p = await start(width);
  const page = await isPhone(p) ? '#p-expenses' : '#wm';
  await see(p, 'body', /Karawang/);
  await go(p, 'expenses');
  await submit(p, 'expense', { amount_rp: '123000', note: 'Coba demo' });
  await see(p, `${page} .row`, /Coba demo/);
  await p.reload(); // what someone records in the demo is still there afterwards
  await see(p, `${page} .row`, /Coba demo/);
  assert.match(await text(p, page), /Rp123\.000/);
  await go(p, 'home');
  await see(p, 'body', /Karawang/);
  await p.context().close();
});
const mills = (width) => () => step(`${width}px: the demo has three mills that share nothing, and years to look back on`, async () => {
  const p = await start(width), phone = await isPhone(p), page = (name) => (phone ? `#p-${name}` : '#wm');
  await go(p, 'overview');
  await see(p, `${page('overview')} table`, /Karawang[\s\S]*Cianjur[\s\S]*Purwakarta/);
  await go(p, 'farmers');
  await see(p, `${page('farmers')} [data-farmer]`, /Pak Darto/);
  await switchTo(p, 'Cianjur');
  await see(p, `${page('farmers')} [data-farmer]`, /Bu Euis/);
  assert.doesNotMatch(await text(p, page('farmers')), /Pak Darto/);
  await go(p, 'books');
  await see(p, page('books'), /Untung bersih/);
  await p.locator(`${page('books')} .yearpick button`).first().click();
  await see(p, page('books'), /Untung bersih[\s\S]*Rp\d/);
  await go(p, 'reports');
  await p.locator(`${page('reports')} [data-finish]`).first().click();
  await see(p, page('reports'), /Sudah selesai/);
  await go(p, 'permits');
  const [file] = await Promise.all([p.waitForEvent('download'), p.locator(`${page('permits')} [data-file]`).first().click()]);
  assert.match(file.suggestedFilename(), /\.pdf$/);
  await p.context().close();
});

await runAll([390, 1440].flatMap((width) => [tryIt(width), mills(width)]));
