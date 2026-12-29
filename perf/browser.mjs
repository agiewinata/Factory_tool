// The same phone, the same mill with two years of records: the app before and now. First visit, opening it again, and moving between pages.
import { chromium } from 'playwright-core'; import { readFileSync, appendFileSync, mkdirSync } from 'node:fs';
mkdirSync('perf/out', { recursive: true }); const say = (l) => { console.log(l); appendFileSync('perf/out/report.txt', l + '\n'); };
const med = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1], browser = await chromium.launch();
for (const [kind, port] of [['old', 4273], ['new', 4173], ['old', 4273], ['new', 4173]]) {
  const APP = `http://localhost:${port}`, mail = readFileSync(`perf/who-${kind}.txt`, 'utf8');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Jakarta' });
  await context.route('https://api.open-meteo.com/**', (r) => r.abort());
  const p = await context.newPage(), cdp = await context.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const net = { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8 * 2.5, uploadThroughput: 750e3 / 8 }; // about a slow 4G
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', net);
  let t = performance.now(); await p.goto(APP); await p.waitForSelector('input[name=email]'); const first = performance.now() - t;
  await p.fill('input[name=email]', mail); await p.fill('input[name=password]', 'kata sandi 123');
  t = performance.now(); await p.click('form[data-form=auth] button[type=submit]'); await p.waitForSelector('#p-home h1'); const signin = performance.now() - t;
  await p.waitForTimeout(2500);
  const again = []; for (let i = 0; i < 5; i++) { t = performance.now(); await p.goto(APP); await p.waitForSelector('#p-home h1'); again.push(performance.now() - t); await p.waitForTimeout(1500); }
  const moves = {}; const tap = async (sel, wait) => { t = performance.now(); await p.locator(sel).first().tap(); await p.locator(wait).first().waitFor(); return performance.now() - t; };
  for (let i = 0; i < 4; i++) for (const [name, via] of [['alerts', '#pnav'], ['margin', '#pnav'], ['menu', '#pnav'], ['history', '#p-menu'], ['menu', '#pnav'], ['payments', '#p-menu'], ['home', '#pnav'], ...(kind === 'new' ? [['menu', '#pnav'], ['farmers', '#p-menu'], ['menu', '#pnav'], ['books', '#p-menu'], ['home', '#pnav']] : [])]) {
    const ms = await tap(`${via} [data-page=${name}]`, `#p-${name} h1`); (moves[name] ??= []).push(ms); await p.waitForTimeout(350);
  }
  say(`${kind}: first visit ${first.toFixed(0)} ms, sign in to first page ${signin.toFixed(0)} ms, open again ${med(again).toFixed(0)} ms, moving: ${Object.entries(moves).map(([k, v]) => `${k} ${med(v).toFixed(0)}`).join(', ')}`);
  await context.close();
}
await browser.close();
