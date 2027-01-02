// Temporary: the few pictures that came out cut off or too early, taken again in the demo (4174).
import { chromium } from 'playwright-core';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';

const DEMO = 'http://localhost:4174', REAL = 'http://localhost:4173', OUT = 'look/out', DAY = '2026-12-29';
mkdirSync(OUT, { recursive: true });
const say = (line) => { console.log(line); appendFileSync(`${OUT}/report.txt`, line + '\n'); };
const browser = await chromium.launch();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const jakartaDay = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

/** Stands in for the weather service. */
function weather(day) {
  const start = Date.parse(`${day}T00:00:00Z`), hours = Array.from({ length: 96 }, (_, i) => `${new Date(start + i * 3600000).toISOString().slice(0, 13)}:00`);
  const temp = (i) => +(27 + 5.6 * Math.sin((((i % 24) - 8) / 24) * 2 * Math.PI)).toFixed(1), rain = (i) => [5, 5, 5, 4, 3, 2, 2, 3, 5, 8, 12, 18, 24, 36, 58, 74, 68, 45, 30, 20, 15, 10, 8, 6][i % 24];
  return {
    current: { temperature_2m: 30.8, apparent_temperature: 35.6, relative_humidity_2m: 71, wind_speed_10m: 9.4, weather_code: 2, is_day: 1 },
    hourly: { time: hours, temperature_2m: hours.map((_, i) => temp(i)), precipitation_probability: hours.map((_, i) => rain(i)), weather_code: hours.map((_, i) => (rain(i) >= 50 ? 61 : rain(i) > 20 ? 3 : 1)) },
    daily: { time: [0, 1, 2, 3].map((d) => new Date(start + d * 864e5).toISOString().slice(0, 10)), temperature_2m_min: [23.4, 23.1, 24, 23.6], temperature_2m_max: [32.6, 33.4, 30.9, 31.8], precipitation_probability_max: [74, 35, 88, 62], weather_code: [61, 2, 95, 63] },
  };
}

/** A window. `demo`: the clock stands at 29 December 2026, 10.20 in Jakarta. */
async function open({ width = 390, height = width < 1000 ? 844 : 900, demo = true, dark = false, calm = true, state } = {}) {
  const phone = width < 1000;
  const context = await browser.newContext({
    bypassCSP: true, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1.5, isMobile: phone, hasTouch: phone, locale: 'id-ID', timezoneId: 'Asia/Jakarta',
    serviceWorkers: 'block', reducedMotion: calm ? 'reduce' : 'no-preference', colorScheme: dark ? 'dark' : 'light', storageState: state,
  });
  await context.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: weather(demo ? DAY : jakartaDay()) }));
  context.setDefaultTimeout(12000);
  if (demo) await context.clock.setFixedTime(new Date(`${DAY}T10:20:00+07:00`));
  const p = await context.newPage();
  p.on('pageerror', (e) => say(`SCRIPT ERROR ${p.url()}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') say(`CONSOLE ${p.url()}: ${m.text().slice(0, 300)}`); });
  p.on('dialog', (d) => { say(`DIALOG ${p.url()}: ${d.message()}`); d.accept(); });
  return p;
}
const HIDE = '#toast{display:none!important}';
async function go(p, path, base = DEMO) {
  await p.goto(base + path);
  await p.locator('h1').first().waitFor();
  await p.addStyleTag({ content: HIDE });
  await p.waitForTimeout(450);
}
async function keep(p, name, picture) {
  writeFileSync(`${OUT}/${name}.png`, picture);
  writeFileSync(`${OUT}/${name}.txt`, `${p.url()}\n${await p.title()}\n${await p.locator('body').innerText()}`);
  const busy = await p.evaluate(() => /Memuat…|Loading…/.test(document.body.innerText));
  if (busy) say(`STILL LOADING ${name}`);
}
/** What is on the screen now. */
const shot = async (p, name) => { await p.waitForTimeout(350); await keep(p, name, await p.screenshot()); };
/** The whole page, however long (up to `cap`): the window is made as tall as the page. */
async function whole(p, name, cap = 9000) {
  const was = p.viewportSize();
  for (let i = 0; i < 2; i++) {
    const tall = await p.evaluate(() => (document.querySelector('.wm, .pv') ?? document.scrollingElement).scrollHeight);
    await p.setViewportSize({ width: was.width, height: Math.min(cap, Math.max(was.height, tall)) });
    await p.waitForTimeout(400);
  }
  const { cut, wide } = await p.evaluate(() => {
    const box = document.querySelector('.wm, .pv') ?? document.scrollingElement;
    return { cut: box.scrollHeight - innerHeight, wide: [...box.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 2 && !e.closest('.mq,.scroll'); }).length };
  });
  if (cut > 2) say(`CUT ${name}: ${cut} px more`);
  if (wide) say(`TOO WIDE ${name}: ${wide}`);
  await keep(p, name, await p.screenshot());
  await p.setViewportSize(was);
  await p.waitForTimeout(250);
}
const part = async (p, name, selector) => { const e = p.locator(selector).first(); await e.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await keep(p, name, await e.screenshot()); };
/** One thing after the other; a step that fails does not stop the next. */
async function steps(p, list) {
  for (const [what, run] of list) {
    try { await run(); } catch (e) { say(`FAILED ${what}: ${e.message.split('\n')[0]}`); writeFileSync(`${OUT}/failed-${what.replace(/\W+/g, '-')}.png`, await p.screenshot().catch(() => Buffer.alloc(0))); }
  }
}

const sheet = (p) => p.locator('.sheet.on');
const next = async (p) => { await sheet(p).locator('[data-nx]').click(); await p.waitForTimeout(250); };
const keys = async (p, digits) => { for (const k of digits) await sheet(p).locator(`[data-key="${k}"]`).click(); };
const clear = async (p) => { for (let i = 0; i < 8; i++) await sheet(p).locator('[data-key="⌫"]').click(); };
const add = async (p, kind) => { await p.locator('[data-add]').first().click(); await sheet(p).locator(`[data-flow="${kind}"]`).click(); await p.waitForTimeout(600); };
const who = async (p, name) => { await sheet(p).locator('[data-who-input]').fill(name); await sheet(p).locator('[data-fw]:not([data-fw=""])').first().click(); };
/** A drawn stand-in for a photo of a scale. */
async function scalePhoto() {
  const p = await (await browser.newContext({ viewport: { width: 900, height: 640 } })).newPage();
  await p.setContent('<body style="margin:0;height:640px;background:#8f9493;display:grid;place-items:center;font-family:sans-serif"><div style="background:#26292a;border-radius:28px;padding:54px 70px;text-align:center"><div style="background:#0a1208;color:#8dff6a;font:700 130px monospace;padding:24px 44px;border-radius:10px">4250</div><div style="color:#d9dcdc;font-size:34px;margin-top:26px">kg · contoh foto timbangan</div></div></body>');
  const picture = await p.screenshot({ type: 'jpeg' });
  await p.context().close();
  return { name: 'timbangan.jpg', mimeType: 'image/jpeg', buffer: picture };
}


/** The profit calendar with room around it, in a window so tall that no bar lies over it. */
async function calendar(p, name) {
  await p.waitForTimeout(500);
  const box = await p.locator('.pcal').first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const size = p.viewportSize(), low = await p.evaluate(() => Math.min(innerHeight, ...[...document.querySelectorAll('.pnav')].map((e) => e.getBoundingClientRect().top)));
  if (box.y < 70 || box.y + box.height + 24 > low) say(`CUT ${name}: ${JSON.stringify(box)} in ${size.height}, bar at ${low}`);
  await keep(p, name, await p.screenshot({ clip: { x: Math.max(0, box.x - 24), y: box.y - 24, width: Math.min(size.width, box.width + 48), height: box.height + 48 } }));
}
const calendars = (width, size) => async () => {
  const p = await open({ width, height: width < 1000 ? 7000 : 6000 });
  await steps(p, [
    ...['week', 'month', 'quarter', 'half', 'year'].map((span) => [`${size}-cal-${span}`, async () => {
      await go(p, '/'); await p.locator(`[data-pick-span=${span}]`).click(); await p.waitForTimeout(600);
      if (span === 'month') await p.locator('[data-pday]:not([disabled])').nth(13).click();
      await calendar(p, `${size}-cal-${span}`);
    }]),
    [`${size}-cal-all`, async () => { await go(p, '/overview'); await p.locator('[data-pick-span=year]').click(); await p.waitForTimeout(700); await calendar(p, `${size}-cal-all`); }],
  ]);
  await p.context().close();
};
async function saved() {
  const p = await open({ calm: false }), photo = await scalePhoto();
  const save = async (name) => { await sheet(p).locator('[data-save]').click(); await sheet(p).locator('.okc').waitFor(); await p.waitForTimeout(3500); await shot(p, name); };
  await steps(p, [
    ['buy', async () => {
      await go(p, '/'); await add(p, 'buy'); await who(p, 'Pak Ujang'); await next(p); await keys(p, '4250'); await next(p); await keys(p, '23'); await next(p); await next(p);
      await sheet(p).locator('[data-extra=deduction]').fill('50'); await sheet(p).locator('[data-photoin]').setInputFiles(photo); await sheet(p).locator('.pp img').waitFor(); await save('sh-buy-6');
    }],
    ['mill', async () => { await go(p, '/'); await add(p, 'mill'); await next(p); await keys(p, '3200'); await next(p); await keys(p, '1775'); await next(p); await save('sh-mill-5'); }],
    ['truck', async () => { await go(p, '/'); await add(p, 'truck'); await sheet(p).locator('[data-plate]').fill('T 8123 KL'); await save('sh-truck-saved'); }],
  ]);
  await p.context().close();
}
await Promise.all([calendars(1440, 'pc')(), calendars(390, 'ph')(), saved()]);
await browser.close();
say('done');
