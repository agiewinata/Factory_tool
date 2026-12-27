// What the app remembers while it is open. Screens read it with useApp(); lib/actions.ts and lib/saves.ts change it with set().
import { useSyncExternalStore } from 'react';
import { T, type Words } from './i18n';
import { formats, type Formats } from './format';
import { saved } from './storage';
import { gateDone, makeView, startCalc, type Calc, type View } from './view';
import type { HistoryKind } from './model';
import type { Id, Lang, Me, Membership, Org, OrgData, PermitKind } from './types';

export type AuthMode = 'in' | 'up' | 'forgot' | 'newpw';
export type FlowKind = 'truck' | 'buy' | 'mill' | 'sell';
export type Period = 'week' | 'month' | 'lastMonth' | '30' | '90';
/** The records that can be opened: a tap on one shows everything about it, with what can be done with it. */
export type OpenTable = 'paddy_purchases' | 'milling_runs' | 'sales' | 'expenses' | 'advances' | 'orders' | 'cash_counts' | 'stock_adjustments';
/** The forms that open on top of a page (components/record/forms). `id` is the farmer, buyer or person it is about. */
export type FormName = 'expense' | 'advance' | 'repay' | 'cash' | 'stock' | 'order' | 'farmer' | 'buyer' | 'member' | 'invite' | 'company' | 'newmill' | 'refuse';
/** What the sheet shows that opens on top of a page. */
export type SheetContent =
  | { kind: 'menu' }
  /** `fix`: a record that was typed wrongly and is written down again. */
  | { kind: 'flow'; flow: FlowKind; gate?: Id; who?: Id | null; whoName?: string; order?: Id; fix?: { table: OpenTable; id: Id } }
  | { kind: 'record'; table: OpenTable; id: Id }
  /** Several records that a warning is about. */
  | { kind: 'records'; title: string; rows: { table: OpenTable; id: Id }[] }
  /** Paying farmers ('buy') or getting paid by buyers ('sell'), for one receipt or several of the same person. `left`: how many wait for the owner. */
  | { kind: 'pay'; side: 'buy' | 'sell'; ids: Id[]; left?: number }
  | { kind: 'form'; form: FormName; id?: Id }
  | { kind: 'permit'; permit: PermitKind; renew: Id | null };
/** A question that has to be answered first, like "Delete 4.820 kg of Pak Ujang?" */
export interface Question { title: string; text?: string; yes: string; no?: string; /** The answer cannot be taken back. */ bad?: boolean; run: () => void }
/** 2-step login: is it on, and the link for the authenticator app while someone is turning it on. */
export interface TwoStep { on: boolean; link?: string }

/** A record or change of longer ago. */
export type OldRow = Record<string, any> & { id: any };

export interface State {
  lang: Lang;
  /** The phone design, or the web (computer) design from 1000 px wide. */
  mode: 'phone' | 'web';
  /** Bigger letters everywhere. */
  big: boolean;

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
  months: Record<string, OldRow[] | 'failed'>; // months of longer ago that were looked at (lib/months.ts)
  online: boolean;

  // choices made on the pages (which page is open is in the address: lib/pages.ts)
  mill: Id | null; // the mill that was opened last
  calc: Calc | null;
  calcOpen: boolean; // the calculator page is open
  profitPeriod: 'today' | 'week' | 'month' | 'lastMonth';
  dismissed: Set<string>; // alerts and warning signs marked as done
  /** `month`: one month of longer ago, like 2026-06, in place of a period. */
  hist: { kind: HistoryKind; period: Period; month: string; mill: Id | 'all'; find: string };
  logWho: Id | '';

  // on top of the screen
  /** `typed`: something was typed in it, so closing it asks first. */
  sheet: { on: boolean; n: number; what: SheetContent | null; typed: boolean };
  ask: Question | null;
  photo: { path: string; id: Id } | null;
  toast: { on: boolean; text: string; undo?: () => void };
}

let state: State = {
  lang: 'id', mode: 'phone', big: false,
  user: null, email: '', authMode: 'in', authNote: '', lastEmail: '', needCode: false, resetToken: '', notSetUp: false, setup: false, twoStep: null,
  orgs: [], mine: [], orgId: null, raw: null, data: null, months: {}, online: true,
  mill: null, calc: null, calcOpen: false, profitPeriod: 'month', dismissed: new Set(),
  hist: { kind: 'buys', period: 'week', month: '', mill: 'all', find: '' }, logWho: '',
  sheet: { on: false, n: 0, what: null, typed: false }, ask: null, photo: null, toast: { on: false, text: '' },
};

/** Takes over what this browser remembers, and what a link in an email says. Once, when the app opens (lib/boot.ts). */
export function wake() {
  const link = new URLSearchParams(location.search);
  const resetToken = link.get('reset') || '';
  const lang = saved.get<Lang>('giling:lang', 'id');
  set({
    lang, big: saved.get('giling:big', false), orgId: saved.get<Id | null>('giling:org', null), dismissed: new Set(saved.get<string[]>('giling:dismissed', [])), online: navigator.onLine,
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
  const key = [data, s.user?.id, s.mine, s.orgs, orgId, s.dismissed, s.lang, Math.floor(Date.now() / 60000), gateDone().length];
  if (view && key.every((x, i) => x === viewKey[i])) return false;
  viewKey = key;
  view = makeView({ data, orgId, mine: s.mine, orgs: s.orgs, me: s.user?.id ?? null, email: s.email, dismissed: s.dismissed }, T[s.lang]);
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
