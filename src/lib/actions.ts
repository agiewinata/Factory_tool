// What happens when someone taps something small: the message at the bottom, the pop-up sheet, the language, the choices on a page.
// Saving is in saves.ts, loading in refresh.ts, signing in and out in session.ts, moving between pages in nav.ts.
import * as M from './model';
import { saved } from './storage';
import { isRetryable } from './sync';
import { startCalc, type Calc, type CalcKey } from './view';
import type { WordKey } from './i18n';
import { getApp, getBase, set, type AuthMode, type SheetContent } from './store';
import type { Id, Lang } from './types';

const S = () => getBase().S;
const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);

// ------------------------------------------------------------ the message at the bottom

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string) {
  set({ toast: { on: true, text } });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set({ toast: { on: false, text } }), 2800);
}

/** The server's hints and codes, with the words for each. A hint says more than a code, so it is looked up first. */
const WORDS: Record<string, WordKey> = {
  no_new_company: 'noNewOrg', needs_ok: 'needsOkErr', need_photo: 'photoNeed', no_photo: 'photoNotYet',
  42501: 'noPermission', 23505: 'dupErr', 23514: 'badValue', '22P02': 'badValue', 23502: 'badValue', 23503: 'linkErr', bad_request: 'badValue', too_big: 'badValue',
};
/** The built-in refusals are in English; the ones our own database rules give are written for people, in Indonesian. */
const BUILT_IN = /permission denied|row-level security|not allowed/i;
/** An error in words a person understands. */
export function errMsg(e: any): string {
  if (isRetryable(e)) return t('needSignal');
  const own = e.code === 'P0001' || (e.code === '42501' && getBase().isId && !BUILT_IN.test(e.message));
  const words = WORDS[e.hint] ?? (own ? undefined : WORDS[e.code]);
  return words ? String(t(words)) : e.message;
}
/** A refusal of our own, with the words to show. */
export const refuse = (message: string) => Object.assign(new Error(message), { code: 'P0001' });

// ------------------------------------------------------------ phone or computer, and the language

let forced: 'phone' | 'web' | null = null;
/** Under 1000 px wide it is the phone design, wider the web design. #phone or #web in the address forces one until the app is opened again. */
export function setMode() {
  const h = location.hash.slice(1);
  if (h === 'web' || h === 'phone') forced = h;
  const mode = forced ?? (innerWidth >= 1000 ? 'web' : 'phone');
  if (mode !== S().mode) set({ mode, sheet: { ...S().sheet, on: false } });
}
export function setLang(lang: Lang) {
  saved.set('giling:lang', lang);
  set({ lang, authNote: '' });
}
export const setAuthMode = (authMode: AuthMode, authNote = '') => set({ authMode, authNote });

// ------------------------------------------------------------ the add-a-record sheet

export function openSheet(what: SheetContent) {
  set({ sheet: { on: true, n: S().sheet.n + 1, what } });
}
export function closeSheet() {
  if (S().sheet.on) set({ sheet: { ...S().sheet, on: false } });
}
/** What this person may record: trucks and paddy, milling results, sales. */
export function addKinds(millId?: Id) {
  const { V } = getApp();
  const ok = (w: M.Can) => V.mills.some((m) => (!millId || m.id === millId) && V.canAt(m.id, w));
  return ([['truck', 'buy'], ['buy', 'buy'], ['mill', 'mill'], ['sell', 'sell']] as const).filter(([, w]) => ok(w)).map(([k]) => k);
}
/** The big + button: opens the sheet, or closes it when it is open. */
export function toggleAdd() {
  if (S().sheet.on) { closeSheet(); return; }
  const kinds = addKinds();
  openSheet(kinds.length === 1 ? { kind: 'flow', flow: kinds[0] } : { kind: 'menu' });
}
/** "Weigh" next to a truck at the gate: buys its paddy. */
export function weighTruck(id: Id) {
  const { V, data } = getApp();
  const v = V.gate.find((x) => x.id === id);
  if (!v) return;
  set({ mill: v.mill_id });
  openSheet({ kind: 'flow', flow: 'buy', gate: v.id, who: v.farmer_id || null, whoName: data.farmers.find((x) => x.id === v.farmer_id)?.name || '' });
}

// ------------------------------------------------------------ small choices on the pages

export const pickCalcMill = (id: Id) => set({ calc: startCalc(getApp().V, id) });
export function slideCalc(key: CalcKey, value: number) {
  const { calc } = S();
  if (calc) set({ calc: { ...calc, [key]: value } as Calc });
}
/** Marks an alert or warning sign as done on this device. */
export function dismiss(id: string) {
  const dismissed = new Set(S().dismissed).add(id);
  saved.set('giling:dismissed', [...dismissed].slice(-300));
  set({ dismissed });
  toast(getBase().isId ? 'Ditandai selesai' : 'Marked done');
}
