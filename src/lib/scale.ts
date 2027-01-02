// The scale on the cable of this computer (Web Serial: Chrome and Edge). What it shows goes to the server with the key of the scale, and from
// there to every phone of the mill. It goes on as long as the app is open here, whoever is signed in, and starts again by itself.
import { api } from './api';
import { follow } from './scale-line';
import { saved } from './storage';

export interface Link { device: string; key: string; baud: number }
export const BAUDS = [1200, 2400, 4800, 9600, 19200] as const;
/** What the page shows about the cable. */
export type CableState = { on: boolean; kg: number | null; still: boolean; problem: '' | 'devUnread' | 'devGone' };

const OFF: CableState = { on: false, kg: null, still: false, problem: '' };
let state = OFF, port: any = null, reader: any = null, listeners: (() => void)[] = [];
export const cable = { get: () => state, subscribe: (f: () => void) => { listeners.push(f); return () => { listeners = listeners.filter((x) => x !== f); }; } };
const say = (patch: Partial<CableState>) => { state = { ...state, ...patch }; listeners.forEach((f) => f()); };

const serial = () => (typeof navigator === 'undefined' ? null : (navigator as any).serial ?? null);
export const canReadScale = (): boolean => !!serial() && window.isSecureContext;
export const scaleLink = () => saved.get<Link | null>('giling:scale', null);
export const keepLink = (link: Link | null) => saved.set('giling:scale', link);

const EVERY = 500, SAME = 5000;
/** Sends a new weight at most twice a second, and the same one every five seconds. */
function sender({ key }: Link) {
  let at = 0, sent = '', busy = false;
  return async (kg: number, still: boolean) => {
    const now = Date.now(), what = `${kg}${still}`;
    if (busy || now - at < (what === sent ? SAME : EVERY)) return;
    busy = true; at = now; sent = what;
    await api('readings', { method: 'POST', key, body: { kg, stable: still } }).catch(() => {}); // no signal: the next one follows in a moment
    busy = false;
  };
}
async function listen(link: Link) {
  await port.open({ baudRate: link.baud });
  say({ on: true, kg: null, problem: '' });
  const next = follow(), send = sender(link), letters = new TextDecoder('latin1');
  const unread = setTimeout(() => { if (state.on && state.kg == null) say({ problem: 'devUnread' }); }, 6000);
  reader = port.readable.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const now = next(letters.decode(value, { stream: true }));
      if (!now) continue;
      if (now.kg !== state.kg || now.still !== state.still) say({ kg: now.kg, still: now.still, problem: '' });
      send(now.kg, now.still);
    }
  } finally {
    clearTimeout(unread);
    reader.releaseLock();
    reader = null;
    await port?.close().catch(() => {});
    port = null;
  }
}
const run = (link: Link) => listen(link).then(() => say(OFF), () => say({ ...OFF, problem: 'devGone' }));

/** Asks which cable it is, and starts reading it. */
export async function connectScale(link: Link) {
  await disconnectScale();
  port = await serial().requestPort();
  keepLink(link);
  run(link);
}
export async function disconnectScale(forget = false) {
  if (forget) keepLink(null);
  await reader?.cancel().catch(() => {});
  say(OFF);
}
/** When the app opens: the cable that was chosen here before. */
export async function resumeScale() {
  const link = scaleLink();
  if (!link || port || !canReadScale()) return;
  [port] = await serial().getPorts();
  if (port) run(link);
}
