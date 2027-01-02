// Temporary: a picture of every page and screen, for the document about Giling. The demo (4174) for the pages, the real app (4173) for signing in and the other roles.
import { chromium } from 'playwright-core';
import pg from 'pg';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { openMailbox } from '../tests/api/mailbox.js';
import { totp } from '../tests/totp.js';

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
async function open({ width = 390, height = width < 1000 ? 844 : 900, demo = true, dark = false, state } = {}) {
  const phone = width < 1000;
  const context = await browser.newContext({
    bypassCSP: true, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1.5, isMobile: phone, hasTouch: phone, locale: 'id-ID', timezoneId: 'Asia/Jakarta',
    serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', storageState: state,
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

const PATHS = {
  home: '/', overview: '/overview', mill: '/mill', alerts: '/alerts', reports: '/reports', menu: '/menu', history: '/history', farmers: '/farmers', stock: '/settings/stock', books: '/books', payments: '/payments',
  expenses: '/expenses', cash: '/cash', advances: '/advances', margin: '/margin', orders: '/orders', approvals: '/approvals', warnings: '/warnings', changes: '/changes', permits: '/permits', tax: '/tax',
  settings: '/settings', mills: '/settings/mills', team: '/settings/team', backup: '/settings/backup', people: '/settings/people', 'two-step': '/settings/two-step',
};
const NAMES = Object.keys(PATHS);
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

// ------------------------------------------------------------ the demo: every page, as the owner

const pages = (size, names) => async () => {
  const p = await open({ width: size === 'pc' ? 1440 : 390 });
  await go(p, '/');
  await steps(p, names.map((name) => [`${size}-${name}`, async () => { await go(p, PATHS[name]); await whole(p, `${size}-${name}`, ['history', 'changes'].includes(name) ? 2600 : 9000); }]));
  await p.context().close();
};
const more = (width, size) => async () => {
  const p = await open({ width });
  await go(p, '/');
  await steps(p, [
    [`${size}-screen`, async () => { await shot(p, `${size}-screen`); }],
    [`${size}-farmer`, async () => { await go(p, '/farmers'); await p.locator('[data-farmer]').nth(2).click(); await p.waitForTimeout(500); await whole(p, `${size}-farmer`); }],
    [`${size}-history-runs`, async () => { await go(p, '/history'); await p.locator('[data-hkind=runs]').click(); await whole(p, `${size}-history-runs`, 1500); }],
    [`${size}-history-sales`, async () => { await p.locator('[data-hkind=sales]').click(); await whole(p, `${size}-history-sales`, 1500); }],
    [`${size}-history-year`, async () => { await p.locator('[data-hkind=buys]').click(); await p.locator('[data-hper=year]').click(); await p.waitForTimeout(700); await whole(p, `${size}-history-year`, 1300); }],
    [`${size}-books-all`, async () => { await go(p, '/books'); await p.locator('[data-bmill=all]').click(); await p.locator('[data-bmonth]').selectOption('11'); await p.waitForTimeout(300); await whole(p, `${size}-books-all`, 1700); }],
    [`${size}-paying`, async () => { await go(p, '/payments'); await p.locator('[data-pay]').first().click(); await shot(p, `${size}-paying`); }],
    [`${size}-repay`, async () => { await go(p, '/advances'); await p.locator('[data-repay]').first().click(); await shot(p, `${size}-repay`); }],
    [`${size}-answer`, async () => { await go(p, '/reports'); await p.locator('[data-answer]').first().click(); await shot(p, `${size}-answer`); }],
    ...['week', 'month', 'quarter', 'half', 'year'].map((span) => [`${size}-cal-${span}`, async () => {
      await go(p, '/'); await p.locator(`[data-pick-span=${span}]`).click(); await p.waitForTimeout(600);
      if (span === 'month') await p.locator('[data-pday]:not([disabled])').nth(13).click();
      await part(p, `${size}-cal-${span}`, '.pcal');
    }]),
    [`${size}-cal-all`, async () => { await go(p, '/overview'); await p.locator('[data-pick-span=year]').click(); await p.waitForTimeout(700); await part(p, `${size}-cal-all`, '.pcal'); }],
  ]);
  await p.context().close();
};

/** Recording: every step of the sheet, on the phone. */
async function recording() {
  const p = await open(), photo = await scalePhoto();
  await go(p, '/');
  await steps(p, [
    ['add', async () => { await p.locator('[data-add]').first().click(); await p.waitForTimeout(600); await shot(p, 'sh-add'); await sheet(p).locator('[data-close]').click(); }],
    ['truck', async () => { await go(p, '/'); await add(p, 'truck'); await sheet(p).locator('[data-plate]').fill('T 8123 KL'); await sheet(p).locator('[data-who-input]').fill('Pak'); await shot(p, 'sh-truck'); }],
    ['buy', async () => {
      await go(p, '/'); await add(p, 'buy'); await shot(p, 'sh-buy-1');
      await who(p, 'Pak Ujang'); await next(p); await keys(p, '4250'); await shot(p, 'sh-buy-2');
      await next(p); await keys(p, '23'); await shot(p, 'sh-buy-3'); await next(p); await shot(p, 'sh-buy-4');
      await next(p); await sheet(p).locator('[data-extra=deduction]').fill('50'); await sheet(p).locator('[data-photoin]').setInputFiles(photo); await sheet(p).locator('.pp img').waitFor();
      await p.setViewportSize({ width: 390, height: 1300 }); await shot(p, 'sh-buy-5'); await p.setViewportSize({ width: 390, height: 844 });
      await sheet(p).locator('[data-save]').click(); await sheet(p).locator('.okc').waitFor(); await p.waitForTimeout(900); await shot(p, 'check-calm-saved');
      const link = await sheet(p).locator('a.wa').getAttribute('href'); writeFileSync(`${OUT}/receipt-buy.txt`, decodeURIComponent(link.split('text=')[1]));
    }],
    ['photo', async () => { await go(p, '/history'); await p.locator('[data-photoid]').first().click(); await p.locator('.lbimg img').waitFor(); await p.waitForTimeout(500); await shot(p, 'sh-photo'); }],
    ['odd', async () => { await go(p, '/'); await add(p, 'buy'); await who(p, 'Pak Darto'); await next(p); await keys(p, '3100'); await next(p); await keys(p, '22'); await next(p); await clear(p); await keys(p, '84750'); await next(p); await shot(p, 'sh-odd'); }],
    ['mill', async () => {
      await go(p, '/'); await add(p, 'mill'); await shot(p, 'sh-mill-1'); await next(p); await keys(p, '3200'); await shot(p, 'sh-mill-2'); await next(p); await keys(p, '1775'); await shot(p, 'sh-mill-3');
      await next(p); await shot(p, 'sh-mill-4');
    }],
    ['sell', async () => {
      await go(p, '/'); await add(p, 'sell'); await sheet(p).locator('[data-who-input]').fill('Agen Pak Hendra'); await sheet(p).locator('[data-fw]').first().click(); await shot(p, 'sh-sell-1'); await next(p); await keys(p, '2500'); await shot(p, 'sh-sell-2');
      await next(p); await shot(p, 'sh-sell-3'); await next(p); await shot(p, 'sh-sell-4'); await sheet(p).locator('[data-save]').click(); await sheet(p).locator('.okc').waitFor();
      const link = await sheet(p).locator('a.wa').getAttribute('href'); writeFileSync(`${OUT}/receipt-sell.txt`, decodeURIComponent(link.split('text=')[1]));
    }],
    ['fix', async () => { await go(p, '/history'); await p.locator('[data-fix]').nth(3).click(); await p.waitForTimeout(700); await p.setViewportSize({ width: 390, height: 1050 }); await shot(p, 'sh-fix'); await p.setViewportSize({ width: 390, height: 844 }); }],
    ['report', async () => { await go(p, '/menu'); const link = await p.locator('[data-report]').first().getAttribute('href'); writeFileSync(`${OUT}/report-day.txt`, decodeURIComponent(link.split('text=')[1])); }],
  ]);
  await p.context().close();
}
/** The other sheets, and small states. */
async function others() {
  const p = await open();
  await go(p, '/');
  await steps(p, [
    ['mills', async () => { await p.locator('[data-millpick]').first().click(); await p.waitForTimeout(600); await shot(p, 'sh-mills'); await sheet(p).locator('[data-newmill]').click(); await p.waitForTimeout(700); await shot(p, 'sh-newmill'); }],
    ['permit', async () => { await go(p, '/permits'); await p.locator('[data-permit=other]').first().click(); await p.waitForTimeout(700); await shot(p, 'sh-permit'); }],
    ['renew', async () => { await go(p, '/permits'); await p.locator('[data-renew]').first().click(); await p.waitForTimeout(700); await shot(p, 'sh-renew'); }],
    ['toast', async () => { await p.goto(`${DEMO}/alerts`); await p.locator('h1').first().waitFor(); await p.waitForTimeout(4500); await p.locator('[data-done]').last().click(); await p.waitForTimeout(500); await shot(p, 'ph-toast'); }],
    ['404', async () => { await go(p, '/tidak-ada'); await shot(p, 'ph-404'); }],
  ]);
  await p.context().close();
}
async function computer() {
  const p = await open({ width: 1440 });
  await go(p, '/');
  await steps(p, [
    ['switch', async () => { await p.locator('[data-millswitch]').click(); await p.waitForTimeout(400); await shot(p, 'pc-switch'); }],
    ['dialog', async () => { await go(p, '/'); await p.locator('[data-add]').first().click(); await p.waitForTimeout(600); await shot(p, 'pc-add'); await sheet(p).locator('[data-flow=buy]').click(); await p.waitForTimeout(500); await who(p, 'Pak Ujang'); await next(p); await keys(p, '4250'); await shot(p, 'pc-buy'); }],
    ['404', async () => { await go(p, '/tidak-ada'); await shot(p, 'pc-404'); }],
  ]);
  await p.context().close();
}
async function looks() {
  for (const [name, how, path, lang] of [
    ['en-pc', { width: 1440 }, '/', 'en'], ['en-ph', {}, '/', 'en'], ['en-ph-menu', {}, '/menu', 'en'], ['dark-pc', { width: 1440, dark: true }, '/', 'id'], ['dark-ph', { dark: true }, '/', 'id'], ['tablet', { width: 820, height: 1180 }, '/', 'id'],
  ]) {
    const p = await open(how);
    await steps(p, [[name, async () => { await go(p, '/'); if (lang === 'en') { await p.locator('[data-lang=en]').first().click(); await p.waitForTimeout(400); } await go(p, path); await shot(p, name); }]]);
    await p.context().close();
  }
}
async function papers() {
  for (const [size, width] of [['pc', 1440], ['ph', 390]]) {
    const p = await open({ width });
    await steps(p, ['panduan', 'privasi'].map((name) => [`${size}-${name}`, async () => { await go(p, `/${name}.html`); await keep(p, `${size}-${name}`, await p.screenshot({ fullPage: true })); }]));
    await p.context().close();
  }
}

// ------------------------------------------------------------ the real app: signing in, starting, and the other roles

const PASSWORD = 'contoh-sandi-123', mail = (name) => `${name}@contoh.test`;
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, allowExitOnIdle: true });
const box = await openMailbox();
const signIn = async (p, name) => { await p.fill('input[name=email]', mail(name)); await p.fill('input[name=password]', PASSWORD); await p.click('form[data-form=auth] button[type=submit]'); };
const TEAM = { manager: 'wawan', clerk: 'rina', operator: 'dedi', accountant: 'yuni', viewer: 'tamu' };
async function real() {
  const c = await open({ width: 1440, demo: false });
  await steps(c, [
    ['pc-signin', async () => { await go(c, '/', REAL); await shot(c, 'pc-signin'); }],
    ['ph-notsetup', async () => {
      const p = await open({ demo: false });
      await p.route('**/api/me', (route) => route.fulfill({ status: 503, json: { code: 'not_set_up', message: 'DATABASE_URL is missing' } }));
      await p.goto(REAL); await p.waitForTimeout(1500); await shot(p, 'ph-notsetup'); await p.context().close();
    }],
  ]);
  const p = await open({ demo: false });
  await steps(p, [
    ['signin', async () => { await go(p, '/', REAL); await shot(p, 'ph-signin'); }],
    ['signup', async () => { await p.click('[data-authmode=up]'); await shot(p, 'ph-signup'); }],
    ['checkmail', async () => { await signIn(p, 'pemilik'); await p.waitForFunction(() => document.querySelector('#auth-ok')?.textContent); await shot(p, 'ph-checkmail'); }],
    ['confirmed', async () => { await p.goto(await box.link(mail('pemilik'), 'verify-email')); await p.waitForFunction(() => document.querySelector('#auth-ok')?.textContent); await shot(p, 'ph-confirmed'); }],
    ['forgot', async () => { await p.click('[data-authmode=forgot]'); await shot(p, 'ph-forgot'); }],
    ['newpw', async () => { await go(p, '/?reset=contoh', REAL); await shot(p, 'ph-newpw'); }],
    ['setup', async () => {
      await go(p, '/', REAL); await signIn(p, 'pemilik'); await p.locator('form[data-form=org]').waitFor();
      await p.fill('input[name=org]', 'PB Sumber Rejeki'); await p.fill('input[name=mill]', 'Karawang'); await p.fill('input[name=cap]', '12'); await shot(p, 'ph-setup');
    }],
    ['sample company', async () => { await p.click('[data-demo]'); await p.locator('#P').waitFor({ timeout: 120000 }); await p.waitForTimeout(2500); }],
    ['team', async () => {
      await go(p, '/settings/team', REAL);
      for (const [role, name] of Object.entries(TEAM)) {
        await p.fill('form[data-form=member] [name=email]', mail(name)); await p.selectOption('form[data-form=member] [name=role]', role); await p.click('form[data-form=member] button[type=submit]');
        await p.locator('.row', { hasText: mail(name) }).waitFor();
      }
      await whole(p, 'real-team');
    }],
    ['role owner', async () => { await go(p, '/menu', REAL); await whole(p, 'role-owner-menu'); }],
  ]);
  for (const [role, name] of Object.entries(TEAM)) {
    const q = await open({ demo: false });
    await steps(q, [[`role ${role}`, async () => {
      const answer = await fetch(`${REAL}/api/auth/sign-up/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin: REAL }, body: JSON.stringify({ name: '', email: mail(name), password: PASSWORD }) });
      if (!answer.ok) throw new Error(`sign-up ${answer.status} ${await answer.text()}`);
      await db.query('update auth.users set email_verified = true where email = $1', [mail(name)]);
      await go(q, '/', REAL); await signIn(q, name); await q.locator('#P h1').first().waitFor(); await q.waitForTimeout(1200);
      await whole(q, `role-${role}-home`); await go(q, '/menu', REAL); await whole(q, `role-${role}-menu`);
    }], [`role ${role} add`, async () => {
      if (!(await q.locator('[data-add]').count())) return say(`${role} has no + button`);
      await q.locator('[data-add]').first().click(); await q.waitForTimeout(700); await shot(q, `role-${role}-add`);
    }], [`role ${role} reports`, async () => { await go(q, '/reports', REAL); await whole(q, `role-${role}-reports`); }],
    [`role ${role} computer`, async () => {
      const w = await open({ width: 1440, demo: false, state: await q.context().storageState() });
      await go(w, '/', REAL); await w.waitForTimeout(800); await shot(w, `role-${role}-pc`); await w.context().close();
    }],
    ...(role === 'operator' ? [['operator orders', async () => { await go(q, '/orders', REAL); await whole(q, 'check-operator-orders'); await go(q, '/alerts', REAL); await whole(q, 'check-operator-alerts'); }]] : []),
    ...(role === 'clerk' ? [['clerk mill', async () => { await go(q, '/mill', REAL); await whole(q, 'check-clerk-mill'); }], ['offline', async () => {
      await go(q, '/', REAL); await q.context().setOffline(true); await q.waitForTimeout(300);
      await add(q, 'truck'); await sheet(q).locator('[data-plate]').fill('T 8123 KL'); await sheet(q).locator('[data-save]').click(); await sheet(q).locator('.okc').waitFor(); await sheet(q).locator('[data-close]').first().click();
      await q.waitForTimeout(3200); await shot(q, 'ph-offline'); await q.context().setOffline(false); await q.waitForTimeout(1500);
    }]] : [])]);
    await q.context().close();
  }
  await steps(p, [
    ['two-step', async () => {
      await go(p, '/settings/two-step', REAL); await p.fill('form[data-form=mfastart] [name=password]', PASSWORD); await p.click('form[data-form=mfastart] button[type=submit]'); await p.locator('svg.qr path').waitFor();
      const secret = await p.locator('code.sec-key').innerText();
      // The picture shows no real key, not even one of a test.
      await p.evaluate(() => { const qr = document.querySelector('svg.qr'); qr.style.background = 'repeating-linear-gradient(45deg,#e6e6e3 0 8px,#fff 8px 16px)'; qr.querySelector('path').style.display = 'none'; document.querySelector('code.sec-key').style.filter = 'blur(6px)'; });
      await shot(p, 'ph-two-step-scan');
      writeFileSync(`${OUT}/ph-two-step-scan.txt`, 'kept out: it holds a key');
      await p.fill('form[data-form=mfaon] [name=code]', totp(secret)); await p.click('form[data-form=mfaon] button[type=submit]'); await p.locator('form[data-form=mfaoff]').waitFor(); await shot(p, 'ph-two-step-on');
      await go(p, '/settings', REAL); await p.click('[data-signout]'); await p.locator('form[data-form=auth]').waitFor(); await wait(500);
      await signIn(p, 'pemilik'); await p.locator('form[data-form=mfa]').waitFor(); await shot(p, 'ph-code');
    }],
  ]);
  await p.context().close(); await c.context().close();
}

const jobs = [real, pages('pc', NAMES.slice(0, 14)), pages('pc', NAMES.slice(14)), pages('ph', NAMES.slice(0, 14)), pages('ph', NAMES.slice(14)), more(1440, 'pc'), more(390, 'ph'), recording, others, computer, looks, papers];
const work = async () => { for (let job; (job = jobs.shift());) await job().catch((e) => say(`STOPPED: ${e.stack.split('\n').slice(0, 3).join(' ')}`)); };
await Promise.all([work(), work(), work(), work()]);
say('done');
await browser.close(); await box.close(); await db.end();
