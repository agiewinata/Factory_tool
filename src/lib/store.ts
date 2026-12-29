// What the app remembers while it is open. Screens read it with useApp(); lib/actions.ts and lib/saves.ts change it with set().
import { useSyncExternalStore } from 'react';
import { T, type Words } from './i18n';
import { formats, type Formats } from './format';
import { saved } from './storage';
import { gateDone, makeView, startCalc, type Calc, type View } from './view';
import type { HistoryKind, HistoryRow } from './model';
import type { Id, Lang, Me, Membership, Org, OrgData, PermitKind } from './types';

export type AuthMode = 'in' | 'up' | 'forgot' | 'newpw';
export type FlowKind = 'truck' | 'buy' | 'mill' | 'sell';
export type Period = 'week' | 'month' | 'lastMonth' | '30' | '90';
/** What the add-a-record sheet shows. */
export type SheetContent =
  | { kind: 'menu' }
  /** `wrong`: a saved record that is put right. */
  | { kind: 'flow'; flow: FlowKind; gate?: Id; who?: Id | null; whoName?: string; wrong?: HistoryRow }
  | { kind: 'newmill' }
  | { kind: 'permit'; permit: PermitKind; renew: Id | null };
/** 2-step login: is it on, and the link for the authenticator app while someone is turning it on. */
export interface TwoStep { on: boolean; link?: string }

export interface State {
  lang: Lang;
  /** The phone design, or the web (computer) design from 1000 px wide. */
  mode: 'phone' | 'web';

  // signing in
  user: Me['user'] | null; // who is signed in
  email: string;
  authMode: AuthMode;
  authNote: string; // the green line under the sign-in form
  lastEmail: string;
  needCode: boolean; // the password was right, the 2-step code is still to come
  resetToken: string; // from the "forgot password" email
  notSetUp: boolean; // the server has no database yet
  setup: boolean; // making another company
  twoStep: TwoStep | null; // null until read

  // the company
  orgs: Org[];
  mine: Membership[];
  orgId: Id | null;
  raw: OrgData | null; // as loaded from the server
  data: OrgData | null; // the same plus what still waits on this phone
  online: boolean;

  // choices made on the pages (which page is open is in the address: lib/pages.ts)
  mill: Id | null; // the mill that was opened last
  calc: Calc | null;
  calcOpen: boolean; // the calculator page is open
  cmp: 'yield' | 'cost' | 'riceToday';
  week: number; // the day picked in the 7-day chart
  dismissed: Set<string>; // alerts and warning signs marked as done
  hist: { kind: HistoryKind; period: Period; mill: Id | 'all' };
  logWho: Id | '';

  // on top of the screen
  sheet: { on: boolean; n: number; what: SheetContent | null };
  photo: { path: string; id: Id } | null;
  toast: { on: boolean; text: string };
}

let state: State = {
  lang: 'id', mode: 'phone',
  user: null, email: '', authMode: 'in', authNote: '', lastEmail: '', needCode: false, resetToken: '', notSetUp: false, setup: false, twoStep: null,
  orgs: [], mine: [], orgId: null, raw: null, data: null, online: true,
  mill: null, calc: null, calcOpen: false, cmp: 'yield', week: 6, dismissed: new Set(),
  hist: { kind: 'buys', period: 'week', mill: 'all' }, logWho: '',
  sheet: { on: false, n: 0, what: null }, photo: null, toast: { on: false, text: '' },
};

/** Takes over what this browser remembers, and what a link in an email says. Once, when the app opens (lib/boot.ts). */
export function wake() {
  const link = new URLSearchParams(location.search);
  const resetToken = link.get('reset') || '';
  const lang = saved.get<Lang>('giling:lang', 'id');
  set({
    lang, orgId: saved.get<Id | null>('giling:org', null), dismissed: new Set(saved.get<string[]>('giling:dismissed', [])), online: navigator.onLine,
    resetToken, authMode: resetToken ? 'newpw' : 'in',
    authNote: link.has('confirmed') ? T[lang][link.has('error') ? 'confirmOld' : 'confirmed'] : '',
  });
  // The link works once, so it does not stay in the address.
  if (resetToken || link.has('confirmed')) history.replaceState(null, '', location.pathname);
}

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

/** Keeps the choices right after a change: the open mill and the calculator's mill still exist. */
function settle(s: State): State {
  const fresh = freshView(s);
  const V = view;
  if (!V) return s;
  const mill = V.snapOf(s.mill) ? s.mill : V.mills[0]?.id ?? null;
  const calcMill = s.calc && V.snapOf(s.calc.m) ? s.calc.m : null;
  // The calculator starts from today's real numbers, except while someone is sliding it.
  const calc = calcMill && !(fresh && !s.calcOpen) ? s.calc : startCalc(V, calcMill ?? mill);
  return mill === s.mill && calc === s.calc ? s : { ...s, mill, calc };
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
