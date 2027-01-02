// Sends what a scale says to Giling, for a computer at the scale that has no Chrome or Edge open. Needs only Node.
//   GILING_URL=https://... GILING_KEY=giling_... node scripts/scale.mjs --from /dev/ttyUSB0      (Windows: --from COM3)
//   ... node scripts/scale.mjs --pretend      a made-up scale: a truck drives on, stands still, unloads and leaves
// The key is on the page "Alat" (Devices). Set the speed of the cable first: stty -F /dev/ttyUSB0 9600 raw, or: mode COM3 BAUD=9600
import { createReadStream } from 'node:fs';
import './ts-hooks.js';

const { follow } = await import('../src/lib/scale-line.ts');
const { GILING_URL: url, GILING_KEY: key } = process.env, from = process.argv[process.argv.indexOf('--from') + 1], pretend = process.argv.includes('--pretend');
if (!url || !key || (!pretend && !process.argv.includes('--from'))) {
  console.error('Set GILING_URL and GILING_KEY, and say --from <port> or --pretend. See the top of scripts/scale.mjs.');
  process.exit(1);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** What an indicator prints while a truck of 8,420 kg comes and goes, and weighs 3,120 kg without its load. */
async function* madeUp() {
  const say = (state, kg) => `${state},GS,+${String(kg).padStart(7)} kg\r\n`, rides = [[0, 8420], [8420, 3120], [3120, 0]];
  for (const [a, b] of rides) {
    for (let i = 1; i <= 4; i++) { yield say('US', Math.round((a + ((b - a) * i) / 4) / 20) * 20); await wait(250); }
    for (let i = 0; i < 6; i++) { yield say('ST', b); await wait(500); }
  }
}

const EVERY = 500, SAME = 5000, next = follow(), letters = new TextDecoder('latin1');
let at = 0, sent = '';
for await (const piece of pretend ? madeUp() : createReadStream(/^COM\d+$/i.test(from) ? `\\\\.\\${from}` : from)) {
  const now = next(typeof piece === 'string' ? piece : letters.decode(piece, { stream: true })), what = JSON.stringify(now);
  if (!now || Date.now() - at < (what === sent ? SAME : EVERY)) continue;
  [at, sent] = [Date.now(), what];
  const answer = await fetch(new URL('/api/readings', url), { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ kg: now.kg, stable: now.still }) }).catch(() => null);
  console.log(`${now.kg} kg${now.still ? '' : ' (moving)'}${answer?.ok ? '' : ` not sent: ${answer?.status ?? 'no connection'}`}`);
  if ([401, 403].includes(answer?.status)) { console.error('Giling does not know this key. Make a new one on the page Devices.'); process.exit(1); }
}
