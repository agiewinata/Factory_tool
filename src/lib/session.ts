// Who is signed in, and which company is open. The login itself is a cookie that only the server can read;
// this phone remembers who it was, so the app also opens with no signal.
import { errMsg, toast } from './actions';
import { api, PREVIEW, whenLoginEnds } from './api';
import { goTo } from './nav';
import { setUser, withPending } from './outbox';
import { refresh, sendOutbox, whenJobChanges } from './refresh';
import { forgetCompanies, saved, savedCompany } from './storage';
import { getBase, set } from './store';
import { isRetryable } from './sync';
import type { Id, Me } from './types';

const S = () => getBase().S;
const savedMe = () => { const me = saved.get<Me | null>('giling:me', null); return me?.user ? me : null; };

/** Shows a company from its copy on this phone, straight away. */
function showCompany(id: Id | null) {
  saved.set('giling:org', id);
  const raw = id ? savedCompany(id) : null;
  set({ orgId: id, raw, data: id ? withPending(raw, id) : null, books: {}, years: {} });
}
function show({ user, orgs, mine }: Me) {
  setUser(user.email);
  set({ user, email: user.email, needCode: false, authNote: '', orgs, mine });
  const { orgId } = S();
  const id = orgs.some((o) => o.id === orgId) ? orgId : orgs[0]?.id ?? null;
  if (id !== orgId || !S().raw) showCompany(id);
}

/** Asks the server who is signed in. With no signal the last answer still counts. False: nobody is. */
async function loadMe(): Promise<boolean> {
  try {
    const me = await api<Me>('me');
    saved.set('giling:me', me);
    forgetCompanies(me.orgs.map((o) => o.id)); // removed from a company: its saved copy goes too
    show(me);
  } catch (e: any) {
    set({ notSetUp: e.code === 'not_set_up' });
    if (!isRetryable(e)) toast(errMsg(e));
  }
  return !!S().user;
}
/** After signing in, and each time the app opens. */
export async function enter() {
  if (await loadMe()) await sendOutbox({ andRefresh: true });
}

/** Opens another company. */
export async function pickOrg(id: Id) {
  set({ mill: null, calc: null, setup: false, sheet: { ...S().sheet, on: false } });
  showCompany(id);
  goTo('home');
  await refresh({ force: true });
}
/** After making a company (or the sample one): read who we are again, then open it. */
export async function openNewOrg(id: Id) {
  await loadMe();
  await pickOrg(id);
}

// ------------------------------------------------------------ signing out

/** Back to the sign-in screen, and nothing of the company stays on this phone. Records that were not sent yet wait for their owner. */
function forget() {
  forgetCompanies();
  saved.remove('giling:me');
  saved.set('giling:org', null);
  setUser('');
  set({
    user: null, email: '', needCode: false, twoStep: null, orgs: [], mine: [], orgId: null, raw: null, data: null, books: {}, years: {}, setup: false,
    mill: null, calc: null, sheet: { ...S().sheet, on: false },
  });
}
/** Ends the login on the server. With no signal that has to wait: until then this phone does not use it any more. */
async function endLogin() {
  try { await api('auth/sign-out', { method: 'POST', body: {} }); saved.remove('giling:signedout'); } catch { /* tried again when the app opens or the signal is back */ }
}
export async function signOut() {
  forget();
  saved.set('giling:signedout', true);
  goTo('home'); // who signs in next starts at the first page
  await endLogin();
  if (PREVIEW) location.reload(); // the demo signs the sample owner in again
}

// ------------------------------------------------------------ opening the app

/** The signal is back, or the app was opened: finish signing out, or bring everything up to date. */
export async function wakeUp() {
  if (saved.get('giling:signedout', false)) await endLogin();
  else await enter();
}
let started = false;
/** Runs once when the app opens. */
export function start() {
  if (started) return;
  started = true;
  whenLoginEnds(forget);
  whenJobChanges(async () => { await loadMe(); });
  const me = savedMe();
  if (me) show(me); // straight away, also with no signal
  wakeUp();
  if (PREVIEW) setTimeout(() => toast(getBase().t('previewNote')), 1200);
}
