// Shared by the browser tests: a real browser, a test inbox, a line to the database, and the taps every test needs.
import { chromium } from 'playwright-core';
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { PAGES } from '../../src/lib/pages.ts';
import { openMailbox } from '../api/mailbox.js';

try { process.loadEnvFile(new URL('../../.env', import.meta.url)); } catch { /* then the values come from outside */ }
export const APP = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
export const PASSWORD = 'test-password-123';
const run = Date.now().toString(36);
export const mail = (who) => `${who}-${run}@test.local`;

// ------------------------------------------------------------ the database, looked at directly

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, allowExitOnIdle: true });
export const sql = async (text, values) => (await db.query(text, values)).rows;
/** Only the first person or an existing owner may start a company; the tests make several. */
export const anyoneMayStart = (yes) => sql('update public.app_settings set anyone_can_create_company = $1', [yes]);
/** Someone with a confirmed address, made without opening the email. */
export async function person(who, password = PASSWORD) {
  const answer = await fetch(`${APP}/api/auth/sign-up/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin: APP }, body: JSON.stringify({ name: '', email: mail(who), password }) });
  if (!answer.ok) throw new Error(`Could not sign up ${who}: ${answer.status} ${await answer.text()}`);
  await sql('update auth.users set email_verified = true where email = $1', [mail(who)]);
  return mail(who);
}

// ------------------------------------------------------------ the browser

export const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
export const box = await openMailbox();
/** Script errors and things the safety rules blocked, from every window. There must be none. */
export const problems = [];
const SHOTS = 'test-shots';
mkdirSync(SHOTS, { recursive: true });

/** The weather service gets a fixed answer: 31 degrees, and dry until three o'clock. */
export function weather() {
  const start = Date.parse(`${new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)}T00:00:00Z`), hours = Array.from({ length: 96 }, (_, i) => i), rain = (i) => (i % 24 >= 15 ? 70 : 10);
  return {
    current: { temperature_2m: 30.8, apparent_temperature: 35.6, relative_humidity_2m: 71, wind_speed_10m: 9.4, weather_code: 2, is_day: 1 },
    hourly: {
      time: hours.map((i) => `${new Date(start + i * 3600000).toISOString().slice(0, 13)}:00`), precipitation_probability: hours.map(rain),
      temperature_2m: hours.map((i) => 27 + 5 * Math.sin((((i % 24) - 8) / 12) * Math.PI)), weather_code: hours.map((i) => (rain(i) > 50 ? 61 : 1)),
    },
    daily: { time: [0, 1, 2, 3].map((d) => new Date(start + d * 864e5).toISOString().slice(0, 10)), temperature_2m_min: [23, 23, 24, 24], temperature_2m_max: [33, 33, 31, 32], precipitation_probability_max: [70, 35, 88, 62], weather_code: [61, 2, 95, 63] },
  };
}
/** A new window: a phone (390 px wide) or a computer (1440). */
export async function open(width = 390, height = width < 1000 ? 844 : 900, { offlineCopy = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: offlineCopy ? 'allow' : 'block' });
  await context.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: weather() }));
  context.setDefaultTimeout(15000);
  const p = await context.newPage();
  p.on('pageerror', (e) => problems.push(`${width}px: ${e.message}`));
  // Not problems: no signal when a test turns it off, and the live reload of `npm run dev`.
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|_next\/hmr/.test(m.text())) problems.push(`${width}px console: ${m.text()}`); });
  p.on('dialog', (d) => d.accept());
  await p.exposeFunction('__blocked', (what) => problems.push(`${width}px safety rules blocked: ${what}`));
  await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__blocked(`${e.violatedDirective} ${e.blockedURI}`)));
  return p;
}
export const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` });
export const settle = (p, ms = 1600) => p.waitForTimeout(ms);
export const text = (p, selector) => p.locator(selector).first().innerText();
/** Waits until this is written somewhere. */
export const see = (p, selector, words) => p.locator(selector).filter({ hasText: words }).first().waitFor();

/** Signal on, and the first page without a sheet over it. */
async function startOver(p) {
  await p.context().setOffline(false);
  await p.goto(APP).catch(() => {});
  await p.waitForSelector('#P h1, #wm h1, #A h1', { timeout: 5000 }).catch(() => {});
}
let passed = 0;
const failed = [];
/** One check. When it fails the next ones still run, so one run shows everything that is wrong. */
export async function step(name, run) {
  try { await run(); passed++; console.log('ok -', name); } catch (e) {
    failed.push(name);
    console.log('NOT OK -', name, '\n', e.stack);
    for (const context of browser.contexts()) for (const p of context.pages()) {
      console.log('  Open page:', p.url(), (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600));
      await startOver(p); // so that the next step does not fail because this one did
    }
  }
}
/** Runs the tests one after the other, then says how it went. */
export async function runAll(tests) {
  try {
    for (const test of tests) await test();
  } catch (e) { failed.push('the test itself'); console.error(e); }
  await browser.close();
  await box.close();
  await db.end();
  if (problems.length) console.error('Script errors, or things the safety rules blocked:', [...new Set(problems)]);
  console.log(`\n${passed} checks passed, ${failed.length} failed${failed.map((name) => `\n  - ${name}`).join('')}`);
  if (failed.length || problems.length) process.exitCode = 1;
}

// ------------------------------------------------------------ taps

const TABS = ['home', 'margin', 'alerts', 'menu'];
const SETTINGS = ['mills', 'team', 'backup', 'people', 'two-step', 'devices', 'import'];
/** Which of the two designs is open. Right after a refresh there is none yet, so it waits for one. */
export async function isPhone(p) {
  await p.locator('#P, #W').first().waitFor();
  return (await p.locator('#P').count()) > 0;
}
/** Opens a page the way a person does: through the menu, on the phone at the bottom, on a computer on the left. */
export async function go(p, name) {
  const phone = await isPhone(p);
  const tap = (where, to) => p.locator(`${where} [data-page="${to}"]:not([data-wmill])`).first().click();
  const above = SETTINGS.includes(name) ? 'settings' : name;
  if (!phone) await tap('#wside', above);
  else if (TABS.includes(above)) await tap('#pnav', above);
  else { await tap('#pnav', 'menu'); await tap('#p-menu', above); }
  if (above !== name) await tap(phone ? '#p-settings' : '#wm', name);
  await p.waitForURL((url) => url.pathname === PAGES[name].path);
  await p.locator(phone ? `#p-${name} h1` : '#wm h1').first().waitFor();
}
export async function signIn(p, who, password = PASSWORD) {
  await p.fill('input[name=email]', mail(who));
  await p.fill('input[name=password]', password);
  await p.click('form[data-form=auth] button[type=submit]');
}
/** Signs up, confirms the email from the message (as the real person would), then signs in. */
export async function signUp(p, who) {
  await p.goto(APP);
  await p.click('[data-authmode=up]');
  await signIn(p, who);
  await p.waitForFunction(() => document.querySelector('#auth-ok')?.textContent);
  await p.goto(await box.link(mail(who), 'verify-email'));
  await see(p, '#auth-ok', /sudah dikonfirmasi/);
  await signIn(p, who);
}
export const signOut = async (p) => { await go(p, 'settings'); await p.click('[data-signout]'); await p.waitForSelector('form[data-form=auth]'); };

export const sheet = (p) => p.locator('.sheet.on');
export const next = (p) => sheet(p).locator('[data-nx]').click();
export async function keys(p, digits) { for (const key of digits) await sheet(p).locator(`[data-key="${key}"]`).click(); }
export async function clearKeys(p) { for (let i = 0; i < 8; i++) await sheet(p).locator('[data-key="⌫"]').click(); }
export async function add(p, kind) {
  await p.locator('[data-add]').first().click();
  await sheet(p).locator(`[data-flow="${kind}"]`).click();
}
/** Saves what is in the sheet, waits for the tick, and closes it. */
export async function save(p) {
  await sheet(p).locator('[data-save]').click();
  await sheet(p).locator('.okc').waitFor();
}
export const close = (p) => sheet(p).locator('[data-close]').first().click();
/** Fills a form on a page and sends it. */
export async function submit(p, name, values) {
  const form = p.locator(`form[data-form=${name}]`).first();
  for (const [field, value] of Object.entries(values)) {
    const box = form.locator(`[name=${field}]`), kind = await box.evaluate((e) => (e.type === 'checkbox' ? 'checkbox' : e.tagName));
    await (kind === 'checkbox' ? box.setChecked(value) : kind === 'SELECT' ? box.selectOption(value) : box.fill(value));
  }
  await form.locator('button[type=submit]').click();
}

// ------------------------------------------------------------ files and receipts

/** Taps a download button and gives { name, sheets } with every row of the Excel file, read by another program. */
export async function downloadExcel(p, button, saveAs) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.click(button)]);
  const path = `${SHOTS}/${saveAs}.xlsx`;
  await file.saveAs(path);
  const read = 'import openpyxl,json,sys;wb=openpyxl.load_workbook(sys.argv[1]);print(json.dumps({ws.title:[[c.value for c in r] for r in ws.iter_rows()] for ws in wb.worksheets}))';
  return { name: file.suggestedFilename(), sheets: JSON.parse(execFileSync('python3', ['-c', read, path], { maxBuffer: 1e8 }).toString()) };
}
/** The words inside a WhatsApp link. */
export const waText = async (link) => decodeURIComponent((await link.getAttribute('href')).split('text=')[1]);
/** Buys paddy up to the last step, where the price and the total are shown. */
export async function buyUntilCheck(p, { farmer, known = false, kg, moisture, price }) {
  await add(p, 'buy');
  await sheet(p).locator('[data-who-input]').pressSequentially(farmer);
  await sheet(p).locator(known ? '[data-fw]' : '[data-fwnew]').first().click();
  await next(p);
  await keys(p, kg);
  await next(p);
  await keys(p, moisture);
  await next(p);
  if (price) { await clearKeys(p); await keys(p, price); }
  await next(p);
}
