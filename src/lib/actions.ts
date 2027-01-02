// What happens when someone taps something small: the message at the bottom, the pop-up sheet, the language, the choices on a page.
// Saving is in saves.ts, loading in refresh.ts, signing in and out in session.ts, moving between pages in nav.ts.
import * as M from './model';
import { saved } from './storage';
import { isRetryable } from './sync';
import { NEEDS } from './flow';
import { goTo } from './nav';
import { PAGES, pageAt } from './pages';
import type { Calc, CalcKey } from './view';
import { loadWords, type WordKey } from './i18n';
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
  no_new_company: 'noNewOrg', needs_ok: 'needsOkErr', need_photo: 'photoNeed', no_photo: 'photoNotYet', over_limit: 'overErr', no_terms: 'tollNoTerms', too_much_out: 'tollTooMuch', lot_empty: 'tollTooMuch', too_much_paid: 'tollPaidMuch',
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
export async function setLang(lang: Lang) {
  try { await loadWords(lang); } catch (e) { return toast(errMsg(e)); }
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
/** What this person may record here: trucks and paddy, milling results, sales. */
export function addKinds() {
  const { V } = getApp();
  return (['truck', 'buy', 'mill', 'sell'] as const).filter((kind) => V.canSee(NEEDS[kind]));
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
  openSheet({ kind: 'flow', flow: 'buy', gate: v.id, who: v.farmer_id || null, whoName: data.farmers.find((x) => x.id === v.farmer_id)?.name || '' });
}

// ------------------------------------------------------------ small choices on the pages

/** From now on every page is about this mill. */
export function setMill(mill: Id) {
  saved.set('giling:mill', mill);
  set({ mill, back: 0, logWho: '', sheet: { ...S().sheet, on: false } });
}
/** Picks another mill in a list. The open page stays, but now about that mill; from the page of all mills its first page opens. */
export function openMill(mill: Id) {
  setMill(mill);
  const page = pageAt(location.pathname);
  if (page && PAGES[page].company) goTo('home');
}
export function slideCalc(key: CalcKey, value: number) {
  const { calc } = S();
  if (calc) set({ calc: { ...calc, [key]: value } as Calc });
}
const MOST_MARKS = 300;
/** Marks an alert as done on this device: it comes back when it gets worse, or after a week. A warning sign (`forGood`) stays away. */
export function dismiss({ id, weight = 0 }: Pick<M.Alert, 'id' | 'weight'>, forGood = false) {
  const { [id]: _, ...others } = S().marks;
  const marks: M.Marks = Object.fromEntries([...Object.entries(others), [id, [weight, forGood ? 0 : Date.now() + M.REST]]].slice(-MOST_MARKS));
  saved.set('giling:done', marks);
  set({ marks });
  toast(t('markedDone'));
}
