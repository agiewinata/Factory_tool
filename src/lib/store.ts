// What the app remembers while it is open. Screens read it with useApp(); lib/actions.ts and lib/saves.ts change it with set().
import { useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import * as db from './db';
import { T, type Words } from './i18n';
import { formats, type Formats } from './format';
import { gateDone, makeView, startCalc, type BookTab, type Calc, type View, type WatchTab } from './view';
import type { HistoryKind } from './model';
import type { Id, Lang, Membership, Org, OrgData, PermitKind } from './types';

export type PhoneView = 'home' | 'mill' | 'margin' | 'alerts' | 'more' | 'money' | 'history' | 'books' | 'watch' | 'legal';
export type WebView = 'overview' | Exclude<PhoneView, 'home'>;
/** How a phone screen comes in: as a tab, pushed from the right, or popped back. */
export type How = 'in-tab' | 'in-push' | 'in-pop';
export type AuthMode = 'in' | 'up' | 'forgot' | 'newpw';
export type FlowKind = 'truck' | 'buy' | 'mill' | 'sell';
export type Period = 'week' | 'month' | 'lastMonth' | '30' | '90';
/** What the add-a-record sheet shows. */
export type SheetContent =
  | { kind: 'menu' }
  | { kind: 'flow'; flow: FlowKind; gate?: Id; who?: Id | null; whoName?: string }
  | { kind: 'newmill' }
  | { kind: 'permit'; permit: PermitKind; renew: Id | null };
export interface Mfa { on: { id: string } | null; enroll: { id: string; qr: string; secret: string } | null }

export interface State {
  lang: Lang;
  /** The phone design, or the web (computer) design from 1000 px wide. */
  mode: 'phone' | 'web';

  // signing in
  session: Session | null;
  email: string;
  authMode: AuthMode;
  authNote: string; // the green line under the sign-in form
  lastEmail: string;
  needCode: boolean; // signed in with a password, the 2-step code is still to come
  recover: boolean; // came from the "forgot password" email
  setup: boolean; // making another company
  mfa: Mfa | null; // null until read

  // the company
  orgs: Org[];
  mine: Membership[];
  orgId: Id | null;
  raw: OrgData | null; // as loaded from the server
  data: OrgData | null; // the same plus what still waits on this phone
  online: boolean;

  // where we are
  pv: PhoneView;
  how: How;
  wv: WebView;
  nav: number; // counts up on every move, so a screen starts fresh each time it is opened
  back: 'home' | 'more';
  mill: Id | null;

  // choices made on the screens
  calc: Calc | null;
  cmp: 'yield' | 'cost' | 'riceToday';
  week: number; // the day picked in the 7-day chart
  dismissed: Set<string>; // alerts and warning signs marked as done
  hist: { kind: HistoryKind; period: Period; mill: Id | 'all' };
  book: BookTab;
  watch: WatchTab;
  logWho: Id | '';

  // on top of the screen
  sheet: { on: boolean; n: number; what: SheetContent | null };
  photo: { path: string; id: Id } | null;
  toast: { on: boolean; text: string };
}

// Read before the login library clears the address: the "forgot password" link opens the new-password form.
const fromEmail = /type=recovery/.test(location.hash + location.search);

let state: State = {
  lang: db.store.get<Lang>('giling:lang', 'id'),
  mode: 'phone',
  session: null, email: '', authMode: fromEmail ? 'newpw' : 'in', authNote: '', lastEmail: '', needCode: false, recover: fromEmail,
  setup: false, mfa: null,
  orgs: [], mine: [], orgId: db.store.get<Id | null>('giling:org', null), raw: null, data: null, online: navigator.onLine,
  pv: 'home', how: 'in-tab', wv: 'overview', nav: 0, back: 'home', mill: null,
  calc: null, cmp: 'yield', week: 6, dismissed: new Set(db.store.get<string[]>('giling:dismissed', [])),
  hist: { kind: 'buys', period: 'week', mill: 'all' }, book: 'exp', watch: 'ok', logWho: '',
  sheet: { on: false, n: 0, what: null }, photo: null, toast: { on: false, text: '' },
};

// ------------------------------------------------------------ the worked-out view

let view: View | null = null;
let viewKey: unknown[] = [];
/** Works the view out again only when the records, the person, the dismissed alerts, the language or the minute change. */
function freshView(s: State): boolean {
  const { data, orgId } = s;
  if (!data || !orgId) { view = null; viewKey = []; return false; }
  const key = [data, s.mine, s.orgs, orgId, s.dismissed, s.lang, Math.floor(Date.now() / 60000), gateDone().length];
  if (view && key.every((x, i) => x === viewKey[i])) return false;
  viewKey = key;
  view = makeView({ data, orgId, mine: s.mine, orgs: s.orgs, email: s.email, dismissed: s.dismissed }, T[s.lang]);
  return true;
}

/** A person only opens the screens their role may see. */
export function mayOpen(V: View, v: PhoneView | WebView): boolean {
  if (v === 'margin' || v === 'money') return V.money;
  if (v === 'books') return V.books.length > 0;
  if (v === 'watch') return V.watch.length > 0;
  if (v === 'legal') return V.legal;
  if (v === 'mill') return V.mills.length > 0;
  return true;
}
/** Keeps the choices right after a change: the open mill, the calculator and the screens still exist. */
function settle(s: State): State {
  const fresh = freshView(s);
  const V = view;
  if (!V) return s;
  const mill = V.snapOf(s.mill) ? s.mill : V.mills[0]?.id ?? null;
  // The calculator starts from today's real numbers, except while someone is sliding it.
  const onCalc = (s.mode === 'phone' ? s.pv : s.wv) === 'margin';
  const calc = !s.calc || !V.snapOf(s.calc.m) || (fresh && !onCalc) ? startCalc(V, s.calc && V.snapOf(s.calc.m) ? s.calc.m : mill) : s.calc;
  const pv = mayOpen(V, s.pv) ? s.pv : 'home', wv = mayOpen(V, s.wv) ? s.wv : 'overview';
  return mill === s.mill && calc === s.calc && pv === s.pv && wv === s.wv ? s : { ...s, mill, calc, pv, wv };
}

// ------------------------------------------------------------ reading and changing it

export interface Base {
  S: State;
  /** Everything worked out from the records; null until a company is open. */
  V: View | null;
  /** The words on screen, in the chosen language: t('save'). */
  t: <K extends keyof Words>(key: K) => Words[K];
  /** Number, money and date formats. */
  f: Formats;
  isId: boolean;
}
/** The same, once a company is open. */
export interface App extends Base { V: View; data: OrgData }

const makeBase = (S: State): Base => ({ S, V: view, t: (k) => T[S.lang][k], f: formats(S.lang), isId: S.lang === 'id' });
let base: Base = makeBase(state);
const listeners = new Set<() => void>();

export const getBase = () => base;
export function set(patch: Partial<State>) {
  state = settle({ ...state, ...patch });
  base = makeBase(state);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** For screens that also show before a company is open (signing in, first start). */
export const useBase = (): Base => useSyncExternalStore(subscribe, getBase, getBase);

const asApp = (b: Base): App => {
  if (!b.V || !b.S.data) throw new Error('No company is open yet');
  return { ...b, V: b.V, data: b.S.data };
};
/** For every screen of an open company: { S, V, data, t, f, isId }. */
export const useApp = (): App => asApp(useBase());
/** The same outside a component, for actions. */
export const getApp = (): App => asApp(base);
