// Watching over the mill: what the gate clerk may see, approvals, scale photos, cash counts, warning signs, permits and tax.
import assert from 'node:assert/strict';
import { buyUntilCheck, close, go, keys, mail, next, save, see, settle, sheet, shot, signUp, sql, step, submit, text } from './helpers.mjs';
import { clerksPhone, ownersPhone } from './people.mjs';

const day = (plus) => new Date(Date.now() + 7 * 3600000 + plus * 864e5).toISOString().slice(0, 10);

export default async function oversight() {
  const p = await ownersPhone(), c = await clerksPhone();
  const [{ org_id: org }] = await sql('select org_id from public.memberships where email = $1', [mail('owner')]);

  await step('the gate clerk sees no money and can only record trucks and paddy', async () => {
    await signUp(c, 'clerk');
    await c.waitForSelector('#p-home h1.ttl');
    await settle(c);
    const home = await text(c, '#p-home');
    assert.doesNotMatch(home, /Untung hari ini/);
    assert.doesNotMatch(home, /Pajak/);
    assert.doesNotMatch(home, /Berhenti/, 'rice was made today');
    await go(p, 'home');
    await settle(p);
    const [theirs, owners] = await Promise.all([c, p].map((x) => x.locator('#ph-r').getAttribute('aria-label')));
    assert.match(theirs, /[1-9]/);
    assert.equal(theirs, owners, 'the same rice as the owner sees');
    assert.equal(await c.locator('#pnav [data-page=margin]').count(), 0);
    assert.equal(await c.locator('[data-newmill]').count(), 0, 'the clerk sees no add-mill button');
    await c.locator('[data-add]').first().click();
    assert.deepEqual(await sheet(c).locator('[data-flow]').evaluateAll((all) => all.map((e) => e.dataset.flow)), ['truck', 'buy']);
    await shot(c, '30-clerk-home');
    await close(c);
    await go(c, 'menu');
    const pages = await c.locator('#p-menu [data-page]').evaluateAll((all) => all.map((e) => e.dataset.page));
    assert.deepEqual(pages, ['reports', 'history', 'farmers', 'mill', 'advances', 'settings'], 'no books, payments, expenses, oversight, permits or tax pages');
    await go(c, 'history');
    assert.deepEqual(await c.locator('#p-history [data-hkind]').evaluateAll((all) => all.map((e) => e.dataset.hkind)), ['buys']);
    await go(c, 'settings');
    assert.deepEqual(await c.locator('#p-settings [data-page]').evaluateAll((all) => all.map((e) => e.dataset.page)), ['two-step']);
  });
  await step('the owner sets an approval limit and makes the scale photo required', async () => {
    await go(p, 'approvals');
    await submit(p, 'rules', { limit: '1000000' });
    await see(p, '#p-approvals', /Rp1,0 jt/);
    await p.locator('#p-approvals [data-photorule]').first().click();
    await p.waitForSelector('#p-approvals [data-photorule][aria-checked=true]');
    await shot(p, '31-phone-approvals');
  });
  let purchase;
  await step('scale photo: the clerk cannot save without it, then the photo goes up with the purchase', async () => {
    await go(c, 'home');
    await c.reload();
    await c.waitForSelector('#p-home h1.ttl');
    await settle(c);
    await buyUntilCheck(c, { farmer: 'Pak Foto', kg: '800', moisture: '21', price: '7500' });
    await sheet(c).locator('[data-save]').click();
    await sheet(c).locator('.ferr').waitFor();
    assert.match(await sheet(c).innerText(), /wajib foto timbangan/);
    const picture = await c.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 }), g = canvas.getContext('2d');
      g.fillStyle = '#ddd'; g.fillRect(0, 0, 1600, 1200);
      g.fillStyle = '#000'; g.font = '200px sans-serif'; g.fillText('800 kg', 300, 700);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await sheet(c).locator('[data-photoin]').setInputFiles({ name: 'scale.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
    await sheet(c).locator('.pp img').waitFor();
    await shot(c, '32-phone-buy-photo');
    await save(c);
    await close(c);
    await c.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
    [purchase] = await sql('select id, photo, mill_id from public.paddy_purchases where gross_kg = 800 order by created_at desc limit 1');
    assert.equal(purchase.photo, `${purchase.mill_id}/${purchase.id}.jpg`);
    const saved = await c.evaluate(async (path) => { const r = await fetch(`/api/photos/${path}`); return { ok: r.ok, size: (await r.blob()).size }; }, purchase.photo);
    assert.ok(saved.ok && saved.size > 1000 && saved.size < 350000, `photo made small: ${JSON.stringify(saved)}`);
  });
  await step('the owner opens the scale photo and clears a big payment', async () => {
    await p.reload();
    await p.waitForSelector('#p-approvals h1.ttl');
    const row = p.locator('#p-approvals .okr', { hasText: 'Pak Foto' });
    await row.locator('[data-photoid]').click();
    await p.locator('.lb.on .lbimg img').waitFor();
    assert.ok(await p.locator('.lb .lbimg img').evaluate((img) => img.decode().then(() => img.naturalWidth > 0)), 'the picture itself shows');
    await shot(p, '33-phone-photo');
    await p.locator('[data-lbclose]').click();
    await p.waitForFunction(() => !document.querySelector('.lb'));
    await row.locator('[data-okyes]').click();
    await row.waitFor({ state: 'detached' });
    const [{ pay_ok_at }] = await sql('select pay_ok_at from public.paddy_purchases where id = $1', [purchase.id]);
    assert.ok(pay_ok_at, 'payment cleared');
  });
  await step('a purchase that is put right keeps its scale photo', async () => {
    await go(p, 'history');
    await p.locator(`[data-fix="${purchase.id}"]`).click();
    await sheet(p).locator('.pp img').waitFor();
    await sheet(p).locator('.review [data-edit]').nth(1).click(); // the weight
    await keys(p, '810');
    await next(p);
    await save(p);
    await close(p);
    const [right] = await sql('select id, photo from public.paddy_purchases where replaces = $1', [purchase.id]);
    assert.equal(right.photo, `${purchase.mill_id}/${right.id}.jpg`);
    const sizes = await p.evaluate((paths) => Promise.all(paths.map(async (path) => (await (await fetch(`/api/photos/${path}`)).blob()).size)), [purchase.photo, right.photo]);
    assert.equal(sizes[0], sizes[1], 'the same picture');
  });
  await step('cash count: a transfer is not in the box, and a short count shows as a warning sign with the amount', async () => {
    await go(p, 'cash');
    await submit(p, 'cash', { counted_rp: '2000000' });
    await see(p, '#p-cash .row', /Rp2\.000\.000/);
    await go(p, 'payments');
    const sold = p.locator('#p-payments [data-pay^="sales:"]'), open = await sold.count();
    await sold.first().click();
    await p.click('#p-payments [data-how=transfer]');
    await p.waitForFunction((n) => document.querySelectorAll('#p-payments [data-pay^="sales:"]').length === n, open - 1);
    await go(p, 'cash');
    await submit(p, 'cash', { counted_rp: '1800000' });
    await see(p, '#p-cash .row', /kurang Rp200\.000/);
    await p.locator('#p-cash details.parts summary').first().click();
    await shot(p, '34-phone-cash');
    await go(p, 'warnings');
    assert.match(await text(p, '#p-warnings'), /kurang Rp200\.000/);
    await shot(p, '35-phone-warnings');
    await go(p, 'alerts');
    assert.match(await text(p, '#p-alerts'), /Kas .* kurang Rp200\.000/);
  });
  await step('who changed what: the owner sees deletions and payments by name', async () => {
    await go(p, 'changes');
    await see(p, '#p-changes', /mengizinkan bayar pembelian gabah 800 kg/);
    assert.match(await text(p, '#p-changes'), /menghapus pembelian gabah/);
    assert.match(await text(p, '#p-changes'), /memperbaiki pembelian gabah 810 kg/);
    await shot(p, '36-phone-changes');
    // The rules go off again for the rest of the tests.
    await go(p, 'approvals');
    await p.locator('#p-approvals [data-photorule]').first().click();
    await p.waitForSelector('#p-approvals [data-photorule][aria-checked=false]');
    await submit(p, 'rules', { limit: '' });
    await see(p, '#toast', /Disimpan/);
  });
  await step('add a mill from the home page: it starts with the first mill\'s machines and settings', async () => {
    const mills = () => sql('select * from public.mills where org_id = $1 order by created_at', [org]);
    const machines = async (mill) => (await sql('select name from public.machines where mill_id = $1 order by name', [mill.id])).map((m) => m.name);
    const before = await mills();
    await go(p, 'home');
    await p.click('#p-home [data-millpick]');
    await sheet(p).locator('[data-newmill]').click();
    await sheet(p).locator('form[data-form=newmill]').waitFor();
    await shot(p, '37-phone-add-mill');
    await submit(p, 'newmill', { name: 'Sukamaju' });
    await see(p, '#toast', /Sudah ada pabrik dengan nama itu/);
    await submit(p, 'newmill', { name: 'Pabrik Tiga', capacity_t_day: '35' });
    await see(p, '#p-home h1', /Pabrik Tiga/);
    const after = await mills();
    assert.equal(after.length, before.length + 1);
    const made = after.find((m) => m.name === 'Pabrik Tiga'), [first] = after;
    assert.equal(Number(made.capacity_t_day), 35);
    assert.deepEqual([made.milling_cost_per_kg, made.hpp_per_kg], [first.milling_cost_per_kg, first.hpp_per_kg]);
    assert.deepEqual(await machines(made), await machines(first));
    // The name at the top of the page opens the other mill again.
    assert.doesNotMatch(await text(p, '#p-home'), /Pak Foto/, 'nothing of the first mill');
    await p.click('#p-home [data-millpick]');
    await sheet(p).locator('[data-wmill]').first().click();
    await see(p, '#p-home h1', /Sukamaju/);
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
    assert.match(await text(p, '#p-alerts'), /Tera ulang timbangan habis dalam 10 hari/);
    await p.locator('#p-alerts [data-page=permits]').first().click();
    await p.waitForSelector('#p-permits h1');
    await p.locator('#p-permits [data-renew]').first().click();
    await sheet(p).locator('form[data-form=permit]').waitFor();
    await submit(p, 'permit', { expires_on: day(375) });
    await p.waitForFunction(() => !/Habis dalam 10 hari/.test(document.querySelector('#p-permits').innerText));
    const [old, renewed, ...more] = await sql('select number, deleted_at from public.permits where org_id = $1 order by created_at', [org]);
    assert.equal(more.length, 0);
    assert.ok(old.deleted_at && !renewed.deleted_at);
    assert.equal(renewed.number, 'TR-001');
  });
}
