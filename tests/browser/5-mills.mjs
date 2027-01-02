// What belongs to one mill or to all: warnings and reports between staff and owner, farmers, documents of a permit,
// the accounting page, the profit calendar with its slider, a year of history, and the page with all mills together.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { downloadExcel, go, mail, open, person, see, settle, shot, signIn, sql, step, submit, text, APP, PASSWORD } from './helpers.mjs';
import { clerksPhone, computer, ownersPhone } from './people.mjs';

const YEAR = new Date(Date.now() + 7 * 3600000).getUTCFullYear();
const news = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // as when the phone is picked up again
/** A small picture, drawn in the page. */
const picture = async (p) => Buffer.from(await p.evaluate(() => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), g = canvas.getContext('2d');
  g.fillStyle = '#c93'; g.fillRect(100, 100, 300, 300);
  return canvas.toDataURL('image/jpeg').split(',')[1];
}), 'base64');

export default async function eachMill() {
  const p = await ownersPhone(), c = await clerksPhone(), w = await computer();
  const [{ org_id: org }] = await sql('select org_id from public.memberships where email = $1', [mail('owner')]);
  const mills = await sql('select id, name from public.mills where org_id = $1 order by created_at', [org]);

  await step('a warning written by staff shows up for the owner, and is done for everyone when one of them marks it', async () => {
    await go(c, 'alerts');
    await submit(c, 'warning', { body: 'Jalan depan pabrik digali sampai sore', urgent: true });
    await see(c, '#p-alerts .row', /Jalan depan pabrik digali/);
    await c.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
    await go(p, 'alerts');
    await news(p);
    const row = p.locator('#p-alerts .row', { hasText: 'Jalan depan pabrik digali' });
    await row.waitFor();
    assert.match(await row.innerText(), new RegExp(mail('clerk').split('@')[0]));
    await shot(p, '50-phone-warning');
    await row.locator('[data-done]').click();
    await see(p, '#p-alerts [data-notice]', /Jalan depan[\s\S]*selesai oleh/);
    await news(c);
    await see(c, '#p-alerts [data-notice]', /Jalan depan[\s\S]*selesai oleh/);
  });
  await step('a report with a photo goes to the owner, who answers; the writer reads the answer, a colleague sees nothing', async () => {
    await go(c, 'reports');
    await c.locator('#p-reports [data-photoin]').setInputFiles({ name: 'mesin.jpg', mimeType: 'image/jpeg', buffer: await picture(c) });
    await c.locator('#p-reports .pp img').waitFor();
    await submit(c, 'report', { topic: 'machine', body: 'Pemutih bunyi kasar' });
    await c.waitForFunction(() => !JSON.parse(localStorage.getItem('giling:outbox') || '[]').length);
    await go(p, 'alerts');
    await news(p);
    await see(p, '#p-alerts .row', /Pemutih bunyi kasar/);
    await go(p, 'reports');
    await p.locator('#p-reports [data-photoid]').first().click();
    await p.locator('.lb.on .lbimg img').waitFor();
    assert.ok(await p.locator('.lb .lbimg img').evaluate((img) => img.decode().then(() => img.naturalWidth > 0)), 'the picture itself shows');
    await p.locator('[data-lbclose]').click();
    await p.locator('#p-reports [data-answer]').first().click();
    await submit(p, 'answer', { reply: 'Matikan dulu, teknisi datang jam 2' });
    await see(p, '#p-reports .answer-of', /teknisi datang jam 2/);
    await shot(p, '51-phone-report');
    await p.locator('#p-reports [data-finish]').first().click();
    await news(c);
    await see(c, '#p-reports', /teknisi datang jam 2[\s\S]*/);
    await person('manager');
    await sql("insert into public.memberships (org_id, mill_id, role, email) values ($1, $2, 'manager', $3)", [org, mills[0].id, mail('manager')]);
    const m = await open();
    await m.goto(APP);
    await signIn(m, 'manager', PASSWORD);
    await m.waitForSelector('#p-home h1');
    await go(m, 'reports');
    await settle(m, 500);
    assert.doesNotMatch(await text(m, '#p-reports'), /Pemutih bunyi/);
    assert.equal(await m.locator('#p-reports [data-millpick]').count(), 0, 'someone of one mill cannot open another');
    await m.context().close();
  });
  await step('farmers: what each one sold and is owed, a number put right, and a new one added', async () => {
    await go(p, 'farmers');
    await settle(p);
    await shot(p, '52-phone-farmers');
    assert.match(await text(p, '#p-farmers'), /Pak Wahyu[\s\S]*Belum dibayar/);
    await p.locator('#p-farmers [data-farmer]', { hasText: 'Pak Wahyu' }).click();
    await see(p, '#p-farmers h1', /Pak Wahyu/);
    await see(p, '#p-farmers .lines', /Belum dibayar[\s\S]*Rp/);
    await submit(p, 'farmer', { phone: '0856 1111 2222' });
    await see(p, '#p-farmers', /0856 1111 2222/);
    await shot(p, '53-phone-farmer');
    await p.click('#p-farmers [data-back]');
    await submit(p, 'farmer', { name: 'Bu Darmi', village: 'Mekarsari', phone: '' });
    await see(p, '#p-farmers [data-farmer]', /Bu Darmi/);
    await submit(p, 'farmer', { name: 'bu darmi' });
    await see(p, '#toast', /Sudah ada petani/);
    const [saved] = await sql("select mill_id from public.farmers where name = 'Bu Darmi'");
    assert.equal(saved.mill_id, mills[0].id);
  });
  await step('a permit takes a PDF and a photo; both open again, and one is taken off', async () => {
    await go(p, 'permits');
    const permit = p.locator('#p-permits .pmt').first(), pdf = Buffer.from('%PDF-1.4\n%%EOF');
    await permit.locator('[data-docin]').setInputFiles({ name: 'surat tera.pdf', mimeType: 'application/pdf', buffer: pdf });
    await see(p, '#p-permits [data-file]', /surat tera\.pdf/);
    await permit.locator('[data-docin]').setInputFiles({ name: 'segel.jpg', mimeType: 'image/jpeg', buffer: await picture(p) });
    await see(p, '#p-permits [data-file]', /segel\.jpg/);
    await shot(p, '54-phone-documents');
    const [file] = await Promise.all([p.waitForEvent('download'), p.locator('#p-permits [data-file]', { hasText: 'surat tera' }).click()]);
    assert.equal(file.suggestedFilename(), 'surat tera.pdf');
    assert.ok(pdf.equals(readFileSync(await file.path())));
    await p.locator('#p-permits [data-file]', { hasText: 'segel' }).click();
    await p.locator('.lb.on .lbimg img').waitFor();
    await p.locator('[data-lbclose]').click();
    await permit.locator('[data-docin]').setInputFiles({ name: 'halaman.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<script>1</script>') });
    await see(p, '#toast', /\S/);
    assert.equal(await permit.locator('[data-file]').count(), 2, 'a web page with the name of a PDF is refused');
    await permit.locator('.file .gx').first().click();
    await p.waitForFunction(() => document.querySelectorAll('#p-permits [data-file]').length === 1);
  });
  await step('accounting: profit and money of the year add up, per month too, and go to Excel', async () => {
    await go(p, 'books');
    await see(p, '#p-books', /Untung bersih/);
    await settle(p);
    await shot(p, '55-phone-books');
    const rupiah = async (name) => Number((await p.locator('#p-books .lines > div', { hasText: name }).first().locator('b').innerText()).replace('−', '-').replace(/[^\d-]/g, ''));
    assert.equal(await rupiah('Pendapatan') + await rupiah(/^Biaya/), await rupiah('Untung bersih'));
    assert.equal(await rupiah('Uang masuk') + await rupiah('Uang keluar'), await rupiah('Selisih'));
    const whole = await rupiah('Uang keluar');
    await p.locator('#p-books [data-bmonth]').selectOption({ index: 1 });
    await see(p, '#p-books', /Untung bersih/);
    assert.ok(Math.abs(await rupiah('Uang keluar')) <= Math.abs(whole));
    await p.locator('#p-books [data-bmonth]').selectOption('0');
    const { name, sheets } = await downloadExcel(p, '#p-books [data-xlsx]', 'books');
    assert.match(name, new RegExp(`${YEAR}.*\\.xlsx$`));
    assert.ok(Object.values(sheets)[0].length >= 5);
    await p.click('#p-books [data-bmill=all]');
    await see(p, '#p-books', /Untung bersih/);
  });
  await step('the profit calendar: the slider goes from a week to a year, a day and a month open, and the arrows go back', async () => {
    await go(w, 'home');
    const slider = w.locator('#wm input[data-span]'), total = w.locator('#pcal-v');
    for (const [k, span] of ['week', 'month', 'quarter', 'half', 'year'].entries()) {
      await slider.fill(String(k));
      await w.waitForSelector(`#wm [data-pcal=${span}]`);
      await total.waitFor();
      assert.equal(await w.locator('#wm [data-pmonth]').count(), { quarter: 3, half: 6, year: 12 }[span] ?? 0);
    }
    await settle(w);
    await w.locator('#wm .pcal').scrollIntoViewIfNeeded();
    await shot(w, '56-web-calendar-year');
    await w.locator('#wm [data-pmonth]:not([disabled])').last().click();
    await w.waitForSelector('#wm [data-pcal=month]');
    await w.locator('#wm [data-pday]:not([disabled])').last().click();
    await see(w, '#wm [data-pdetails]', /Hasil giling/);
    await shot(w, '57-web-calendar-day');
    const now = await text(w, '#wm [data-pcal-when]');
    await w.click('#wm [data-pcal-back]');
    await w.waitForFunction((was) => document.querySelector('[data-pcal-when]').innerText !== was, now);
    await w.click('#wm [data-pcal-next]');
    assert.equal(await text(w, '#wm [data-pcal-when]'), now);
    assert.equal(await w.locator('#wm [data-pday]').count() >= 28, true);
  });
  await step('history: a whole year, also one that was not on the phone yet', async () => {
    await sql(`insert into public.paddy_purchases (mill_id, farmer_id, gross_kg, moisture_pct, price_per_kg, paid, created_at)
      select $1, id, 4321, 21, 7100, true, make_timestamptz($2, 3, 5, 9, 0, 0, 'Asia/Jakarta') from public.farmers where mill_id = $1 and name = 'Bu Darmi'`, [mills[0].id, YEAR - 1]);
    await p.reload();
    await go(p, 'history');
    await p.click('#p-history [data-hkind=buys]');
    await p.click('#p-history [data-hper=year]');
    await see(p, '#p-history .row', /Pak Wahyu/);
    assert.doesNotMatch(await text(p, '#p-history'), /4\.321 kg/);
    await p.locator('#p-history .yearpick button').first().click();
    await see(p, '#p-history .row', /4\.321 kg/);
    await shot(p, '58-phone-history-year');
    // Counted, because early in January the older purchases of the other tests are in last year too.
    assert.match(await text(p, '#p-history .htot'), new RegExp(`\\b${await p.locator('#p-history .row').count()} catatan`));
    await p.click('#p-history [data-hper=week]');
  });
  await step('all mills on one page: each with its own numbers, and everything added up', async () => {
    await go(p, 'overview');
    await settle(p);
    await shot(p, '59-phone-overview');
    const words = await text(p, '#p-overview');
    for (const { name } of mills) assert.match(words, new RegExp(name));
    for (const part of [/Beras hari ini/, /Kalender untung/, /Stok semua pabrik/, /Uang belum lunas/]) assert.match(words, part);
    await p.locator('#p-overview tr[data-wmill]', { hasText: mills[1].name }).click();
    await see(p, '#p-home h1', new RegExp(mills[1].name));
    await go(p, 'farmers');
    assert.equal(await p.locator('#p-farmers [data-farmer]').count(), 0, 'a new mill has no farmers of its own yet');
    await p.click('#p-farmers [data-millpick]');
    await p.locator('.sheet.on [data-wmill]').first().click();
    await see(p, '#p-farmers [data-farmer]', /Pak Wahyu/);
  });
}
