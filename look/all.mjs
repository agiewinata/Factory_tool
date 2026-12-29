// The demo in a real browser: pages as pictures, on a phone and a computer.
import { chromium } from 'playwright-core';
import { appendFileSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const NEW = 'http://localhost:4174', OUT = 'look/out';
mkdirSync(OUT, { recursive: true });
const say = (line) => { console.log(line); appendFileSync(`${OUT}/report.txt`, line + '\n'); };
const browser = await chromium.launch();
const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), at = (hour) => new Date(`${day}T${hour}:00+07:00`);
const weather = (time) => {
  const start = Date.parse(`${day}T00:00:00Z`), hours = Array.from({ length: 96 }, (_, i) => new Date(start + i * 3600000).toISOString().slice(0, 13) + ':00');
  const temp = (i) => +(27 + 5.6 * Math.sin(((i % 24) - 8) / 24 * 2 * Math.PI)).toFixed(1), rain = (i) => [5,5,5,4,3,2,2,3,5,8,12,18,24,36,58,74,68,45,30,20,15,10,8,6][i % 24];
  return { current: { temperature_2m: 30.8, apparent_temperature: 35.6, relative_humidity_2m: 71, wind_speed_10m: 9.4, weather_code: 2, is_day: 1 },
    hourly: { time: hours, temperature_2m: hours.map((_, i) => temp(i)), precipitation_probability: hours.map((_, i) => rain(i)), weather_code: hours.map((_, i) => (rain(i) >= 50 ? 61 : rain(i) > 20 ? 3 : 1)) },
    daily: { time: [0,1,2,3].map((d) => new Date(start + d * 864e5).toISOString().slice(0, 10)), temperature_2m_min: [23.4,23.1,24,23.6], temperature_2m_max: [32.6,33.4,30.9,31.8], precipitation_probability_max: [74,35,88,62], weather_code: [61,2,95,63] } };
};
async function open({ width, height, lang = 'id', dark = false, hour = '10:20', motion = 'reduce', mill }) {
  const phone = width < 1000, time = at(hour);
  const context = await browser.newContext({ bypassCSP: true, viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'id-ID', timezoneId: 'Asia/Jakarta', serviceWorkers: 'block', reducedMotion: motion, colorScheme: dark ? 'dark' : 'light' });
  await context.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: weather(time) }));
  context.setDefaultTimeout(10000);
  await context.clock.setFixedTime(time);
  const p = await context.newPage();
  p.on('pageerror', (e) => say(`SCRIPT ERROR ${p.url()}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') say(`CONSOLE ${p.url()}: ${m.text().slice(0, 300)}`); });
  await p.goto(NEW + '/'); await p.locator('h1').first().waitFor();
  if (lang === 'en') await p.locator('[data-lang=en]').first().click();
  if (mill) await p.evaluate((n) => { const d = Object.keys(localStorage).find((k) => k.startsWith('giling:data:')); const id = JSON.parse(localStorage.getItem(d)).mills[n].id; localStorage.setItem('giling:mill', JSON.stringify(id)); }, mill);
  return p;
}
const ACTIONS = {
  day: async (p) => { await p.locator('[data-pday]:not([disabled])').nth(8).click(); },
  week: async (p) => { await p.locator('[data-pick-span=week]').click(); }, quarter: async (p) => { await p.locator('[data-pick-span=quarter]').click(); },
  half: async (p) => { await p.locator('[data-pick-span=half]').click(); }, year: async (p) => { await p.locator('[data-pick-span=year]').click(); },
  cal: async (p) => { await p.locator('.pcal').scrollIntoViewIfNeeded(); await p.locator('.pcal').evaluate((e) => e.scrollIntoView({ block: 'start' })); },
  wx: async (p) => { await p.locator('[data-wx]').evaluate((e) => e.scrollIntoView({ block: 'start' })); },
  farmer: async (p) => { await p.locator('[data-farmer]').first().click(); await p.waitForTimeout(300); },
  switch: async (p) => { await p.locator('[data-millswitch]').click(); }, pick: async (p) => { await p.locator('[data-millpick]').first().click(); await p.waitForTimeout(600); },
  hyear: async (p) => { await p.locator('[data-hper=year]').click(); }, answer: async (p) => { await p.locator('[data-answer]').first().click(); },
};
/** shots: [name, path, ...actions] */
async function shoot({ name, shots, ...how }) {
  const p = await open(how);
  for (const [shot, path, ...actions] of shots) {
    try {
      await p.goto(NEW + path); await p.locator('h1').first().waitFor(); await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.waitForTimeout(350);
      for (const a of actions) { await ACTIONS[a](p); await p.waitForTimeout(400); }
      writeFileSync(`${OUT}/${name}-${shot}.png`, await p.screenshot());
      writeFileSync(`${OUT}/${name}-${shot}.txt`, await p.locator(how.width < 1000 ? 'body' : '#wm').first().innerText());
      const wide = await p.evaluate(() => { const box = document.querySelector('.pv, .wm'); return [...box.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 2 && !e.closest('.mq,.scroll,.car'); }).slice(0, 3).map((e) => e.className || e.tagName); });
      if (wide.length) say(`TOO WIDE ${name}-${shot}: ${wide.join(' | ')}`);
    } catch (e) { say(`FAILED ${name}-${shot}: ${e.message.split('\n')[0]}`); writeFileSync(`${OUT}/${name}-${shot}-failed.png`, await p.screenshot().catch(() => Buffer.alloc(0))); }
  }
  await p.context().close();
}
const jobs = JSON.parse(readFileSync('look/jobs.json', 'utf8')).map((job) => () => shoot(job));
const work = async () => { for (let job; (job = jobs.shift());) await job().catch((e) => say(`STOPPED: ${e.stack.split('\n').slice(0, 3).join(' ')}`)); };
await Promise.all([work(), work(), work(), work()]);
say('done'); await browser.close();
