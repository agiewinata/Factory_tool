// Watching over the mill: what the gate clerk may see, approvals, scale photos, cash counts, warning signs, permits and tax.
import assert from 'node:assert/strict';
import { buyUntilCheck, close, go, mail, openPerson, save, see, settle, sheet, shot, signUp, sql, step, submit, text } from './helpers.mjs';
import { clerksPhone, ownersPhone } from './people.mjs';

const day = (plus) => new Date(Date.now() + 7 * 3600000 + plus * 864e5).toISOString().slice(0, 10);

export default async function oversight() {
  const p = await ownersPhone(), c = await clerksPhone();
  const [{ org_id: org }] = await sql('select org_id from public.memberships where email = $1', [mail('owner')]);

  await step('the gate clerk sees no profit or debts and can only record trucks and paddy', async () => {
    await signUp(c, 'clerk');
    await c.waitForSelector('#p-home h1');
    await settle(c);
    const home = await text(c, '#p-home');
    assert.doesNotMatch(home, /Untung|Belum dibayar ke/);
    assert.equal(await c.locator('#pnav [data-page=profit]').count(), 0);
    assert.deepEqual(await c.locator('#p-home [data-flow]').evaluateAll((all) => all.map((e) => e.dataset.flow)), ['truck', 'buy'], 'the two things a clerk records all day are big buttons');
    await c.locator('[data-add]').first().click();
    assert.deepEqual(await sheet(c).locator('[data-flow]').evaluateAll((all) => all.map((e) => e.dataset.flow)), ['truck', 'buy']);
    await shot(c, '30-clerk-home');
    await close(c);
    await go(c, 'menu');
    const pages = await c.locator('#p-menu [data-page]').evaluateAll((all) => all.map((e) => e.dataset.page));
    assert.deepEqual(pages, ['history', 'advances', 'farmers', 'mill', 'settings'], 'no profit, payments, expenses, cash, approvals, permits or tax pages');
    await go(c, 'history');
    assert.deepEqual(await c.locator('#p-history [data-hkind]').evaluateAll((all) => all.map((e) => e.dataset.hkind)), ['buys']);
    await go(c, 'settings');
    assert.deepEqual(await c.locator('#p-settings [data-page]').evaluateAll((all) => all.map((e) => e.dataset.page)), ['two-step']);
  });
  await step('the owner sets an approval limit and makes the scale photo required', async () => {
    await go(p, 'rules');
    await submit(p, 'rules', { limit: '1000000' });
    await see(p, '#toast', /Disimpan/);
    await p.locator('#p-rules [data-photorule]').first().click();
    await p.waitForSelector('#p-rules [data-photorule][aria-checked=true]');
    await shot(p, '31-phone-rules');
    await go(p, 'approvals');
    await see(p, '#p-approvals', /Rp1\.000\.000/);
  });
  let purchase;
  await step('scale photo: the clerk cannot save without it, then the photo goes up with the purchase', async () => {
    await go(c, 'home');
    await c.reload();
    await c.waitForSelector('#p-home h1');
    await settle(c);
    await buyUntilCheck(c, { farmer: 'Pak Foto', kg: '800', moisture: '21', price: '7500' });
    await sheet(c).locator('[data-save]').click();
    await see(c, '.sheet.on .err', /wajib foto timbangan/);
    const picture = await c.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 }), g = canvas.getContext('2d');
      g.fillStyle = '#ddd'; g.fillRect(0, 0, 1600, 1200);
      g.fillStyle = '#000'; g.font = '200px sans-serif'; g.fillText('800 kg', 300, 700);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await sheet(c).locator('[data-photoin]').setInputFiles({ name: 'scale.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
    await sheet(c).locator('.shotpick img').waitFor();
    await shot(c, '32-phone-buy-photo');
    await save(c);
    await close(c);
    await c.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
    [purchase] = await sql('select id, photo, mill_id from public.paddy_purchases where gross_kg = 800 order by created_at desc limit 1');
    assert.equal(purchase.photo, `${purchase.mill_id}/${purchase.id}.jpg`);
    const saved = await c.evaluate(async (path) => { const r = await fetch(`/api/photos/${path}`); return { ok: r.ok, size: (await r.blob()).size }; }, purchase.photo);
    assert.ok(saved.ok && saved.size > 1000 && saved.size < 350000, `photo made small: ${JSON.stringify(saved)}`);
  });
  await step('the owner opens the scale photo and says no to a big payment, which nobody pays then, and yes after all', async () => {
    await p.reload();
    await p.waitForSelector('#p-approvals h1');
    const row = p.locator('#p-approvals .row', { hasText: 'Pak Foto' });
    await see(p, '#p-approvals .row', /oleh Bu Kasir/); // the name of who wrote it down, not an email address
    await shot(p, '32-phone-approvals');
    await row.locator('[data-see]').click();
    await sheet(p).locator('[data-photoid]').click();
    await p.locator('.lb.on .lbimg img').waitFor();
    assert.ok(await p.locator('.lb .lbimg img').evaluate((img) => img.decode().then(() => img.naturalWidth > 0)), 'the picture itself shows');
    await shot(p, '33-phone-photo');
    await p.locator('[data-lbclose]').click();
    await p.waitForFunction(() => !document.querySelector('.lb'));
    await close(p);
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
    const saved = async () => (await sql('select pay_ok_at, pay_no_why from public.paddy_purchases where id = $1', [purchase.id]))[0];
    await row.locator('[data-okno]').click();
    await submit(p, 'refuse', { pay_no_why: 'Timbang ulang' });
    await row.locator('[data-said=no]').waitFor(); // the row stays in its place, with the way back on it
    assert.equal((await saved()).pay_no_why, 'Timbang ulang');
    await row.locator('[data-undecide]').click();
    await row.locator('[data-okno]').click();
    await submit(p, 'refuse', { pay_no_why: 'Timbang ulang' });
    await row.locator('[data-said=no]').waitFor();
    // The no also holds for the owner: "pay the farmer" leaves this one out and says so.
    await openPerson(p, 'farmers', 'Pak Foto');
    await see(p, '#p-farmer [data-waiting]', /jangan dibayar/);
    assert.equal(await p.locator('#p-farmer [data-payall]').count(), 0);
    await go(p, 'approvals');
    const refused = p.locator('#p-approvals [data-refused]', { hasText: 'Timbang ulang' });
    await refused.locator('[data-yesafterall]').click();
    await refused.waitFor({ state: 'detached' });
    const { pay_ok_at, pay_no_why } = await saved();
    assert.ok(pay_ok_at && !pay_no_why, 'payment cleared');
  });
  await step('cash count: a short count shows as a warning sign with the amount', async () => {
    await go(p, 'cash');
    for (const [counted, shows] of [['2000000', /Rp2\.000\.000/], ['1800000', /kurang Rp200\.000/]]) {
      await p.click('#p-cash [data-form-open=cash]');
      await submit(p, 'cash', { counted_rp: counted });
      await see(p, '#p-cash .row', shows);
    }
    await shot(p, '34-phone-cash');
    await go(p, 'alerts');
    assert.match(await text(p, '#p-alerts'), /Kas .* kurang Rp200\.000/);
    await shot(p, '35-phone-alerts');
    await p.locator('#p-alerts [data-do=cashShort]').click(); // opens the count, with how it was worked out
    await see(p, '.sheet.on', /Hitungan sebelumnya[\s\S]*Seharusnya ada[\s\S]*Rp2\.000\.000/);
    await close(p);
    await p.locator('.sheet.on').waitFor({ state: 'detached' });
  });
  await step('who changed what: the owner sees deletions and payments by name', async () => {
    await go(p, 'changes');
    await see(p, '#p-changes', /mengizinkan bayar pembelian gabah Pak Foto/);
    assert.match(await text(p, '#p-changes'), /menghapus pembelian gabah/);
    await shot(p, '36-phone-changes');
    // The rules go off again for the rest of the tests.
    await go(p, 'rules');
    await p.locator('#p-rules [data-photorule]').first().click();
    await p.waitForSelector('#p-rules [data-photorule][aria-checked=false]');
    await submit(p, 'rules', { limit: '' });
    await see(p, '#toast', /Disimpan/);
  });
  await step('add a mill: it starts with the first mill\'s machines and settings', async () => {
    const mills = () => sql('select * from public.mills where org_id = $1 order by created_at', [org]);
    const machines = async (mill) => (await sql('select name from public.machines where mill_id = $1 order by name', [mill.id])).map((m) => m.name);
    const before = await mills();
    await go(p, 'mills');
    await p.locator('#p-mills [data-newmill]').click();
    await sheet(p).locator('form[data-form=newmill]').waitFor();
    await shot(p, '37-phone-add-mill');
    await submit(p, 'newmill', { name: 'Haurgeulis' });
    await see(p, '.sheet.on .err', /Sudah ada pabrik dengan nama itu/);
    await submit(p, 'newmill', { name: 'Pabrik Tiga', capacity_t_day: '35' });
    await see(p, '#p-mill h1', /Pabrik Tiga/);
    const after = await mills();
    assert.equal(after.length, before.length + 1);
    const made = after.find((m) => m.name === 'Pabrik Tiga'), [first] = after;
    assert.equal(Number(made.capacity_t_day), 35);
    assert.deepEqual([made.milling_cost_per_kg, made.hpp_per_kg], [first.milling_cost_per_kg, first.hpp_per_kg]);
    assert.deepEqual(await machines(made), await machines(first));
    // On the phone the mills are cards to swipe through; a dot below them brings its card to the front.
    await go(p, 'home');
    await p.locator('[data-cdot="1"]').click();
    await p.waitForSelector('[data-cdot="1"][aria-pressed=true]');
  });
  await step('tax: the 0.5% rule is worked out from the sales', async () => {
    await go(p, 'tax');
    await submit(p, 'tax', { entity: 'person', regime: 'final05', prior_turnover_rp: '480000000' });
    await see(p, '#p-tax', /Sisa bebas pajak tahun ini/);
    const [saved] = await sql('select regime, prior_turnover_rp from public.tax_settings where org_id = $1', [org]);
    assert.equal(saved.regime, 'final05');
    assert.equal(Number(saved.prior_turnover_rp), 480000000);
  });
  await step('permits: one that ends soon warns, and renewing it hides the old one', async () => {
    await go(p, 'permits');
    await p.locator('#p-permits [data-permit=scale]').click();
    await sheet(p).locator('form[data-form=permit]').waitFor();
    assert.equal(await sheet(p).locator('input[name=name]').inputValue(), 'Tera ulang timbangan');
    await submit(p, 'permit', { number: 'TR-001', expires_on: day(10) });
    await see(p, '#p-permits', /Habis dalam 10 hari/);
    await shot(p, '38-phone-permits');
    await go(p, 'alerts');
    assert.match(await text(p, '#p-alerts'), /Tera ulang timbangan habis 10 hari lagi/);
    await p.locator('#p-alerts [data-do=permit]').first().click();
    await sheet(p).locator('form[data-form=permit]').waitFor();
    await submit(p, 'permit', { expires_on: day(375) });
    await p.waitForFunction(() => !document.querySelector('#p-alerts [data-do=permit]'));
    await go(p, 'permits');
    assert.doesNotMatch(await text(p, '#p-permits'), /Habis dalam 10 hari/);
    const [old, renewed, ...more] = await sql('select number, deleted_at from public.permits where org_id = $1 order by created_at', [org]);
    assert.equal(more.length, 0);
    assert.ok(old.deleted_at && !renewed.deleted_at);
    assert.equal(renewed.number, 'TR-001');
  });
}
