// Shared by the browser tests: a real browser, a test inbox, a line to the database, and the taps every test needs.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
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

/** A new window: a phone (390 px wide) or a computer (1440). */
export async function open(width = 390, height = width < 1000 ? 844 : 900, { offlineCopy = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: offlineCopy ? 'allow' : 'block' });
  // The weather service gets a fixed answer: dry until three o'clock.
  await context.route('https://api.open-meteo.com/**', (route) => {
    const base = new Date(Date.now() + 7 * 3600000);
    const time = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), i)).toISOString().slice(0, 13) + ':00');
    route.fulfill({ json: { hourly: { time, precipitation_probability: time.map((_, i) => (i % 24 >= 15 ? 70 : 10)) } } });
  });
  context.setDefaultTimeout(15000);
  const p = await context.newPage();
  p.on('pageerror', (e) => problems.push(`${width}px: ${e.message}`));
  // Not problems: no signal when a test turns it off, and the live reload of `npm run dev`.
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|_next\/hmr/.test(m.text())) problems.push(`${width}px console: ${m.text()}`); });
  p.on('dialog', (d) => { problems.push(`${width}px the browser itself asked: ${d.message()}`); d.accept(); }); // the app has its own question box
  await p.exposeFunction('__blocked', (what) => problems.push(`${width}px safety rules blocked: ${what}`));
  await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__blocked(`${e.violatedDirective} ${e.blockedURI}`)));
  return p;
}
export const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` });
export const settle = (p, ms = 1600) => p.waitForTimeout(ms);
export const text = (p, selector) => p.locator(selector).first().innerText();
/** Waits until this is written somewhere. */
export const see = (p, selector, words) => p.locator(selector).filter({ hasText: words }).first().waitFor();

let passed = 0;
const failed = [];
/** One check. When it fails the next ones still run, so one run shows everything that is wrong. */
export async function step(name, run) {
  try { await run(); passed++; console.log('ok -', name); } catch (e) {
    failed.push(name);
    console.log('NOT OK -', name, '\n', e.stack);
    for (const context of browser.contexts()) for (const p of context.pages()) console.log('  Open page:', p.url(), (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600));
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

const TABS = ['home', 'profit', 'alerts', 'menu'];
const SETTINGS = ['mills', 'rules', 'team', 'backup', 'people', 'two-step'];
export const isPhone = async (p) => (await p.locator('#P').count()) > 0;
/** Opens a page the way a person does: through the menu, on the phone at the bottom, on a computer on the left. */
export async function go(p, name) {
  const phone = await isPhone(p);
  const tap = (where, to) => p.locator(`${where} [data-page="${to}"]:not([data-wmill])`).first().click();
  const above = SETTINGS.includes(name) ? 'settings' : name;
  if (!phone) await tap('#wside', above);
  else if (TABS.includes(above)) await tap('#pnav', above);
  else { await tap('#pnav', 'menu'); await tap('#p-menu', above); }
  if (above !== name) await tap(phone ? '#p-settings' : '#wm', name);
  await p.waitForURL((url) => url.pathname === (name === 'home' ? '/' : `/${above === name ? '' : 'settings/'}${name}`));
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
/** Answers the question that the app asks before it deletes or throws away something. */
export async function answer(p, yes = true) {
  const words = await text(p, '.ask h2');
  await p.click(yes ? '.ask [data-yes]' : '.ask [data-no]');
  await p.locator('.ask').waitFor({ state: 'detached' });
  return words;
}
/** Closes what is open without saving what was typed. */
export async function drop(p) { await close(p); assert.match(await answer(p), /Buang catatan ini/); }
/** Opens a form from "Record what?": an expense, an advance, an order, a cash count or a stock count. */
export async function openForm(p, name) {
  await p.locator('[data-add]').first().click();
  await sheet(p).locator('[data-more]').click();
  await sheet(p).locator(`[data-form-open=${name}]`).click();
}
/** Opens the farmer or buyer of this name from their list. */
export async function openPerson(p, list, name) {
  await go(p, list);
  await p.locator('[data-person]', { hasText: name }).first().click();
  await see(p, 'h1', name);
}
/** Types a name and picks that person. Someone who is not in the list yet is made new on purpose. Gives back whether they were known. */
export async function pickWho(where, name) {
  await where.locator('[data-who-input]').fill(name);
  const known = where.locator('[data-fw]', { hasText: name }), fresh = where.locator('[data-fwnew]');
  await known.or(fresh).first().waitFor();
  const there = await known.count() > 0;
  await (there ? known.first() : fresh).click();
  return there;
}
/** Pays what stands in the sheet, in cash or by transfer. */
export async function payNow(p, how) {
  await sheet(p).locator(`[data-how=${how}]`).click();
  await sheet(p).locator('[data-paynow]').click();
}
/** Fills a form on a page and sends it. */
export async function submit(p, name, values) {
  const form = p.locator(`form[data-form=${name}]`).first();
  for (const [field, value] of Object.entries(values)) {
    const who = form.locator(`[data-namefield=${field}]`);
    if (await who.count()) { await pickWho(who, value); continue; }
    const box = form.locator(`[name=${field}]`);
    if (await box.evaluate((e) => e.tagName === 'SELECT')) await box.selectOption(value); else await box.fill(value);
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
export async function buyUntilCheck(p, { farmer, kg, moisture, price }) {
  await add(p, 'buy');
  if (!await pickWho(sheet(p), farmer)) await next(p); // a tap on a known name goes on by itself
  await keys(p, kg);
  await next(p);
  await keys(p, moisture);
  await next(p);
  if (price) await keys(p, price); // typing takes the place of the last price
  await next(p);
}
