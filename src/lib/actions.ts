// What happens when someone taps something, apart from saving records (that is in saves.ts):
// moving between screens, loading, signing in and out, and the message at the bottom.
import type { Session } from '@supabase/supabase-js';
import * as db from './db';
import * as M from './model';
import { gateDone, startCalc, type Calc, type CalcKey } from './view';
import { getApp, getBase, mayOpen, set, type AuthMode, type How, type PhoneView, type SheetContent, type WebView } from './store';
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

/** An error in words a person understands. */
export function errMsg(e: any): string {
  if (db.isNetErr(e)) return t('needSignal');
  // The database explains its own refusals in Indonesian; its built-in ones are in English.
  if (e?.code === '42501') return getBase().isId && e.message && !/permission denied|row-level security/i.test(e.message) ? e.message : t('noPermission');
  if (e?.hint === 'no_new_company') return t('noNewOrg');
  if (e?.hint === 'needs_ok') return t('needsOkErr');
  if (e?.hint === 'need_photo') return t('photoNeed');
  if (e?.hint === 'no_photo') return t('photoNotYet');
  if (e?.code === 'P0001') return e.message;
  if (e?.code === '23505') return t('dupErr');
  if (e?.code === '23514' || e?.code === '22P02' || e?.code === '23502') return t('badValue');
  if (e?.code === '23503') return t('linkErr');
  return e?.message || String(e);
}
/** A refusal of our own, with the words to show. */
export const refuse = (message: string) => Object.assign(new Error(message), { code: 'P0001' });

// ------------------------------------------------------------ moving between screens

const isSub = (v: PhoneView) => v === 'money' || v === 'history' || v === 'books' || v === 'watch' || v === 'legal';
/** Opens a phone screen. */
export function goPhone(v: PhoneView, how: How = 'in-tab') {
  const { S, V } = getApp();
  if (!mayOpen(V, v)) v = 'home';
  const back = isSub(v) && S.pv !== v && !isSub(S.pv) ? (S.pv === 'more' ? 'more' : 'home') : S.back;
  set({ pv: v, how, back, nav: S.nav + 1 });
}
/** Opens a web (computer) screen. */
export function goWeb(v: WebView) {
  const { S, V } = getApp();
  set({ wv: mayOpen(V, v) ? v : 'overview', nav: S.nav + 1 });
}
/** Opens a screen that both designs have, in the one that is showing. */
export function go(v: Exclude<PhoneView, 'home'>, how: How = 'in-tab') {
  if (S().mode === 'phone') goPhone(v, how); else goWeb(v);
}
/** The back arrow on a phone screen. */
export const goBack = () => goPhone(isSub(S().pv) ? S().back : 'home', 'in-pop');
export function openMill(id: Id) {
  set({ mill: id });
  go('mill', 'in-push');
}
/** Under 1000 px wide it is the phone design, wider the web design. #phone or #web in the address forces one. */
export function setMode() {
  const h = location.hash.slice(1);
  const mode = h === 'web' || h === 'phone' ? h : innerWidth >= 1000 ? 'web' : 'phone';
  if (mode !== S().mode) set({ mode, sheet: { ...S().sheet, on: false }, nav: S().nav + 1 });
}
export function setLang(lang: Lang) {
  db.store.set('giling:lang', lang);
  set({ lang });
}

// ------------------------------------------------------------ the add-a-record sheet

export function openSheet(what: SheetContent) {
  set({ sheet: { on: true, n: S().sheet.n + 1, what } });
}
export function closeSheet() {
  set({ sheet: { ...S().sheet, on: false } });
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

// ------------------------------------------------------------ small choices on the screens

export const pickCalcMill = (id: Id) => set({ calc: startCalc(getApp().V, id) });
export function slideCalc(key: CalcKey, value: number) {
  const { calc } = S();
  if (calc) set({ calc: { ...calc, [key]: value } as Calc });
}
/** Marks an alert or warning sign as done on this device. */
export function dismiss(id: string) {
  const dismissed = new Set(S().dismissed).add(id);
  db.store.set('giling:dismissed', [...dismissed].slice(-300));
  set({ dismissed });
  toast(getBase().isId ? 'Ditandai selesai' : 'Marked done');
}

// ------------------------------------------------------------ loading and sending

const pendSig = () => db.outbox().map((x) => x.row.id).join() + '|' + gateDone().join();
let shownSig: string | null = null;
/** Shows a record straight away, before it is sent. */
export function showPending() {
  const { raw, orgId } = S();
  shownSig = null;
  if (raw && orgId) set({ data: db.withPending(raw, orgId) });
}
/** Send what is waiting, then show the result. With andRefresh, also fetch what others changed. */
export async function sendOutbox({ andRefresh = false } = {}) {
  if (!db.sb) return;
  const r = await db.flush();
  // A truck that was weighed is then marked done (an update, so it waits until the outbox is empty).
  if (!r.offline && !db.outbox().length) {
    for (const id of gateDone()) {
      try { await db.update('gate_visits', { id }, { done_at: new Date().toISOString() }); } catch (e) { if (db.isNetErr(e)) break; }
      db.store.set('giling:gatedone', gateDone().filter((x) => x !== id));
    }
  }
  set({ online: !r.offline && navigator.onLine });
  if (r.failed.length) toast((r.failed.length > 1 ? t('refusedN')(r.failed.length) + ' ' : '') + errMsg(r.failed[0].error));
  return refresh({ fetch: andRefresh || r.sent > 0 || r.failed.length > 0 });
}

interface RefreshOptions { fetch?: boolean; force?: boolean }
let refreshing: Promise<void> | null = null;
let again: RefreshOptions | null = null;
/** Brings the screen up to date. fetch: download changes first. force: draw even if nothing changed. */
export function refresh({ fetch = true, force = false }: RefreshOptions = {}): Promise<void> {
  if (!S().session || !S().orgId) return Promise.resolve();
  if (refreshing) { again = { fetch: fetch || again?.fetch, force: force || again?.force }; return refreshing; }
  refreshing = (async () => {
    const org = S().orgId!;
    const raw = S().raw;
    const prev = raw && raw.orgId === org ? raw : null;
    let next = prev || db.cachedOrg(org);
    let changed = !prev;
    let online = S().online;
    if (fetch) {
      try {
        next = await db.loadOrg(org, prev);
        online = true;
        changed = !db.sameData(prev, next);
      } catch (e) {
        if (!db.isNetErr(e)) toast(errMsg(e));
        online = false;
      }
    }
    if (org !== S().orgId || !S().session) return; // switched company or signed out in the meantime
    const sig = pendSig() + '|' + online;
    if (!changed && !force && sig === shownSig && S().data) { set({ raw: next, online }); return; }
    shownSig = sig;
    set({ raw: next, online, data: db.withPending(next, org) });
  })().finally(() => {
    refreshing = null;
    if (again) { const a = again; again = null; refresh(a); }
  });
  return refreshing;
}

async function loadMe() {
  try {
    const { orgs, mine } = await db.myOrgs();
    db.store.set('giling:me', { orgs, mine, email: S().email });
    db.forgetOtherOrgs(orgs.map((o) => o.id)); // removed from a company: its saved copy goes too
    set({ orgs, mine });
  } catch (e) {
    const c = db.store.get<any>('giling:me', null);
    if (c && c.email === S().email) set({ orgs: c.orgs, mine: c.mine }); else if (!db.isNetErr(e)) toast(errMsg(e));
  }
  const { orgs, orgId } = S();
  const id = orgs.some((o) => o.id === orgId) ? orgId : orgs[0]?.id || null;
  if (id !== orgId) set({ orgId: id });
  db.store.set('giling:org', id);
}
/** Opens another company. */
export async function pickOrg(id: Id) {
  db.store.set('giling:org', id);
  const raw = db.cachedOrg(id);
  set({
    orgId: id, raw, data: db.withPending(raw, id), mill: null, calc: null, setup: false,
    pv: 'home', how: 'in-tab', wv: 'overview', nav: S().nav + 1, sheet: { ...S().sheet, on: false },
  });
  await refresh({ force: true });
}
/** After making a company (or the sample one): read who we are again, then open it. */
export async function openNewOrg(id: Id) {
  await loadMe();
  await pickOrg(id);
}

// ------------------------------------------------------------ signing in and out

export const setAuthMode = (authMode: AuthMode, authNote = '') => set({ authMode, authNote });

export async function signOut() {
  // Forget this phone's copy of the company data first, so nothing stays behind even with no signal.
  db.clearCache();
  db.store.set('giling:org', null);
  set({ orgId: null });
  try { await db.sb!.auth.signOut(); } catch { /* no signal */ }
  try { await db.sb!.auth.signOut({ scope: 'local' }); } catch { /* already out */ }
  if (db.PREVIEW) location.reload(); // the preview signs the sample owner in again
}

export async function onSession(session: Session | null) {
  const before = S().session?.user?.id;
  const email = session?.user?.email?.toLowerCase() || '';
  db.setUser(email);
  if (!session) {
    set({
      session: null, email: '', needCode: false, mfa: null, orgs: [], mine: [], raw: null, data: null, setup: false,
      pv: 'home', wv: 'overview', mill: null, calc: null, sheet: { ...S().sheet, on: false },
    });
    return;
  }
  // With 2-step login on, a password alone opens nothing: not even the copy saved on this phone.
  let needCode = false;
  try {
    const { data: lv } = await db.sb!.auth.mfa.getAuthenticatorAssuranceLevel();
    needCode = lv?.nextLevel === 'aal2' && lv?.currentLevel !== 'aal2';
  } catch { /* no signal */ }
  if (needCode) { set({ session, email, needCode, raw: null, data: null }); return; }
  set({ session, email, needCode });
  if (before === session.user.id && S().data) return;
  await loadMe();
  const org = S().orgId;
  if (!org) return;
  const raw = db.cachedOrg(org);
  set({ raw, data: db.withPending(raw, org) });
  await sendOutbox({ andRefresh: true });
}

// ------------------------------------------------------------ start

let started = false;
/** Runs once when the app opens: listens for sign-in and sign-out. */
export function start() {
  if (started) return;
  started = true;
  if (db.PREVIEW) setTimeout(() => toast(t('previewNote')), 1200);
  if (!db.sb) return;
  db.sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY' && !recoverDone) set({ recover: true, authMode: 'newpw' }); // came from the "forgot password" email
    setTimeout(() => onSession(session), 0);
  });
}
let recoverDone = false;
/** The new password from the "forgot password" email is saved. */
export function recovered() {
  recoverDone = true;
  set({ recover: false, authMode: 'in', authNote: '' });
}
