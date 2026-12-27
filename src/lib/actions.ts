// What happens when someone taps something small: the message at the bottom, the pop-up sheet, the language, the choices on a page.
// Saving is in saves.ts, loading in refresh.ts, signing in and out in session.ts, moving between pages in nav.ts.
import * as M from './model';
import { saved } from './storage';
import { isRetryable } from './sync';
import { startCalc, type Calc, type CalcKey } from './view';
import type { WordKey } from './i18n';
import { closed, opened } from './back';
import { getApp, getBase, set, type AuthMode, type FormName, type OpenTable, type Question, type SheetContent } from './store';
import type { Id, Lang } from './types';

const S = () => getBase().S;
const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);

// ------------------------------------------------------------ the message at the bottom, and questions

let toastTimer: ReturnType<typeof setTimeout>;
/** Shows a message for a while. With `undo` it stays longer and has a button that takes the change back. */
export function toast(text: string, undo?: () => void) {
  set({ toast: { on: true, text, undo } });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 9000 : 4000);
}
export const hideToast = () => set({ toast: { ...S().toast, on: false } });

/** Asks before something is done. The answer runs `run`. */
export const askFirst = (ask: Question) => set({ ask });
export function answer(yes: boolean) {
  const { ask } = S();
  set({ ask: null });
  if (yes) ask?.run();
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
  if (mode === S().mode) return;
  closeSheet();
  set({ mode });
}
export function setLang(lang: Lang) {
  saved.set('giling:lang', lang);
  set({ lang, authNote: '' });
}
/** Bigger letters, for this phone or computer. */
export function setBig(big: boolean) {
  saved.set('giling:big', big);
  set({ big });
}
export const setAuthMode = (authMode: AuthMode, authNote = '') => set({ authMode, authNote });

// ------------------------------------------------------------ the sheet on top of a page

export function openSheet(what: SheetContent) {
  set({ sheet: { on: true, n: S().sheet.n + 1, what, typed: false } });
  opened();
}
/** Closes it at once: after saving, or when there is nothing to lose. */
export function closeSheet() {
  if (!S().sheet.on) return;
  set({ sheet: { ...S().sheet, on: false, typed: false } });
  closed();
}
/** Something was typed in the sheet, so leaving it asks first. */
export const markTyped = () => { if (!S().sheet.typed) set({ sheet: { ...S().sheet, typed: true } }); };
/** The cross, Escape or a tap next to the sheet. */
export function leaveSheet() {
  if (!S().sheet.typed) { closeSheet(); return; }
  askFirst({ title: t('dropQ'), text: t('dropS'), yes: t('dropYes'), no: t('dropNo'), bad: true, run: closeSheet });
}

let stepBack: (() => boolean) | null = null;
/** A sheet with steps says here how to go one step back; it answers false on its first step. */
export const setStepBack = (run: (() => boolean) | null) => { stepBack = run; };
/** The back button of the phone. True: something is still open. */
export function backOnTop(): boolean {
  const { ask, photo, sheet } = S();
  if (ask) { set({ ask: null }); return sheet.on; }
  if (photo) { set({ photo: null }); return sheet.on; }
  if (!sheet.on || stepBack?.()) return sheet.on;
  if (!sheet.typed) { set({ sheet: { ...sheet, on: false } }); return false; }
  leaveSheet();
  return true;
}

/** What this person may record: trucks and paddy, milling results, sales. */
export function addKinds(millId?: Id) {
  const { V } = getApp();
  const ok = (w: M.Can) => V.mills.some((m) => (!millId || m.id === millId) && V.canAt(m.id, w));
  return ([['truck', 'buy'], ['buy', 'buy'], ['mill', 'mill'], ['sell', 'sell']] as const).filter(([, w]) => ok(w)).map(([k]) => k);
}
/** The other things that can be written down, each in a form of its own. */
const FORMS = [['expense', 'expensesAdd'], ['advance', 'advancesAdd'], ['order', 'ordersAdd'], ['cash', 'cashCount'], ['stock', 'adjust']] as const satisfies readonly (readonly [FormName, M.Can])[];
export function addForms() {
  const { V } = getApp();
  return FORMS.filter(([, may]) => V.canSee(may)).map(([form]) => form);
}
/** The Record button: opens the sheet, or closes it when it is open. */
export function toggleAdd() {
  if (S().sheet.on) { leaveSheet(); return; }
  const kinds = addKinds();
  openSheet(kinds.length === 1 && !addForms().length ? { kind: 'flow', flow: kinds[0] } : { kind: 'menu' });
}
export const openRecord = (table: OpenTable, id: Id) => openSheet({ kind: 'record', table, id });
export const openForm = (form: FormName, id?: Id) => openSheet({ kind: 'form', form, id });
/** "Weigh" next to a truck at the gate: buys its paddy. */
export function weighTruck(id: Id) {
  const { V, data } = getApp();
  const v = V.gate.find((x) => x.id === id);
  if (!v) return;
  set({ mill: v.mill_id });
  openSheet({ kind: 'flow', flow: 'buy', gate: v.id, who: v.farmer_id || null, whoName: data.farmers.find((x) => x.id === v.farmer_id)?.name || '' });
}

/** Records a delivery for an order: a sale to that buyer. */
export function deliverOrder(o: M.OrderRow) {
  set({ mill: o.mill_id });
  openSheet({ kind: 'flow', flow: 'sell', who: o.buyer_id, whoName: getApp().data.buyers.find((b) => b.id === o.buyer_id)?.name || '', item: o.item, order: o.id });
}

// ------------------------------------------------------------ small choices on the pages

export const pickCalcMill = (id: Id) => set({ calc: startCalc(getApp().V, id) });
export function slideCalc(key: CalcKey, value: number) {
  const { calc } = S();
  if (calc) set({ calc: { ...calc, [key]: value } as Calc });
}
/** Marks alerts as checked on this phone or computer; `checked: false` takes that back. */
export function markChecked(ids: string[], checked = true) {
  const dismissed = new Set(S().dismissed);
  for (const id of ids) if (checked) dismissed.add(id); else dismissed.delete(id);
  saved.set('giling:dismissed', [...dismissed].slice(-300));
  set({ dismissed });
  if (checked) toast(t('sigDoneOk'), () => markChecked(ids, false));
}
