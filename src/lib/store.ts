// What the app remembers while it is open. Screens read it with useApp(); lib/actions.ts and lib/saves.ts change it with set().
import { useSyncExternalStore } from 'react';
import { T, type Words } from './i18n';
import { formats, type Formats } from './format';
import { saved } from './storage';
import { gateDone, makeView, startCalc, type Calc, type View } from './view';
import type { HistoryKind, HistoryRow, Marks, PeriodKey, Span } from './model';
import type { Books, Id, Lang, Me, Membership, Mill, MillingRun, Org, OrgData, PermitKind, Purchase, Sale } from './types';

export type AuthMode = 'in' | 'up' | 'forgot' | 'newpw';
export type FlowKind = 'truck' | 'buy' | 'mill' | 'sell';
/** What the add-a-record sheet shows. */
/** Something older that was fetched: when, and which copy of the records was on screen then. */
export interface Older<T> { got: T; at: number; of: OrgData | null }
/** A purchase, milling result or sale of an older year. */
export type OlderRow = Purchase | MillingRun | Sale;

/** The photo that is open, full screen. */
export interface OpenPhoto { id: Id; /** Its address under /api. */ path: string; /** The photo itself, while it still waits on this phone. */ waiting?: string; title: string; by: string }

export type SheetContent =
  | { kind: 'menu' }
  /** `wrong`: a saved record that is put right. */
  | { kind: 'flow'; flow: FlowKind; gate?: Id; who?: Id | null; whoName?: string; wrong?: HistoryRow }
  | { kind: 'mills' }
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
  mill: Id | null; // the open mill: every page is about this one
  calc: Calc | null;
  calcOpen: boolean; // the calculator page is open
  cmp: 'yield' | 'cost' | 'riceToday';
  marks: Marks; // alerts and warning signs marked as done
  hist: { kind: HistoryKind; period: PeriodKey; year: number };
  span: Span; // the profit calendar: a week, a month ...
  back: number; // and how many of those back in time
  logWho: Id | '';

  // older numbers, loaded when a page asks for them (lib/older.ts)
  books: Record<string | number, Older<Books>>;
  /** The records of a year, by mill, kind and year. */
  years: Record<string | number, Older<OlderRow[]>>;

  // on top of the screen
  sheet: { on: boolean; n: number; what: SheetContent | null };
  photo: OpenPhoto | null;
  toast: { on: boolean; text: string };
}

let state: State = {
  lang: 'id', mode: 'phone',
  user: null, email: '', authMode: 'in', authNote: '', lastEmail: '', needCode: false, resetToken: '', notSetUp: false, setup: false, twoStep: null,
  orgs: [], mine: [], orgId: null, raw: null, data: null, online: true,
  mill: null, calc: null, calcOpen: false, cmp: 'yield', marks: {},
  hist: { kind: 'buys', period: 'week', year: 0 }, span: 'month', back: 0, logWho: '', books: {}, years: {},
  sheet: { on: false, n: 0, what: null }, photo: null, toast: { on: false, text: '' },
};

/** Takes over what this browser remembers, and what a link in an email says. Once, when the app opens (lib/boot.ts). */
export function wake() {
  const link = new URLSearchParams(location.search);
  const resetToken = link.get('reset') || '';
  const lang = saved.get<Lang>('giling:lang', 'id');
  set({
    lang, orgId: saved.get<Id | null>('giling:org', null), mill: saved.get<Id | null>('giling:mill', null), marks: saved.get<Marks>('giling:done', {}), online: navigator.onLine,
    resetToken, authMode: resetToken ? 'newpw' : 'in',
    authNote: link.has('confirmed') ? T[lang][link.has('error') ? 'confirmOld' : 'confirmed'] : '',
  });
  // The link works once, so it does not stay in the address.
  if (resetToken || link.has('confirmed')) history.replaceState(null, '', location.pathname);
}

// ------------------------------------------------------------ the worked-out view

const views = new Map<Id, View>();
let viewKey: unknown[] = [];
/** Forgets the views when the records, the person, the marks, the language or the minute change. */
function freshViews(s: State): boolean {
  const key = [s.data, s.mine, s.marks, s.lang, Math.floor(Date.now() / 60000), gateDone().length];
  if (key.every((x, i) => x === viewKey[i])) return false;
  viewKey = key;
  views.clear();
  return true;
}
/** Everything worked out about one mill. Only when someone looks at it, and once for each change. */
function viewOf(s: State, id: Id): View {
  let view = views.get(id);
  if (!view) {
    const mill = s.data!.mills.find((m) => m.id === id)!;
    views.set(id, (view = makeView({ all: s.data!, mill, mine: s.mine, me: s.user?.id ?? null, email: s.email, marks: s.marks }, T[s.lang])));
  }
  return view;
}

/** Keeps the choices right after a change: the open mill still exists, and the calculator is about that mill. */
function settle(s: State): State {
  const fresh = freshViews(s), mills = s.data?.mills ?? [];
  if (!mills.length) return s;
  const mill = mills.some((m) => m.id === s.mill) ? s.mill! : mills[0].id;
  // The calculator starts from today's real numbers, except while someone is sliding it.
  const calc = s.calc && mill === state.mill && !(fresh && !s.calcOpen) ? s.calc : startCalc(viewOf(s, mill));
  return mill === s.mill && calc === s.calc ? s : { ...s, mill, calc };
}

// ------------------------------------------------------------ reading and changing it

export interface Base {
  S: State;
  /** Everything worked out about the open mill; null until a company is open. */
  V: View | null;
  /** The words on screen, in the chosen language: t('save'). */
  t: <K extends keyof Words>(key: K) => Words[K];
  /** Number, money and date formats. */
  f: Formats;
  isId: boolean;
}
/** The same, once a company is open. */
export interface App extends Base {
  V: View;
  /** The records of the open mill only. All of the company's are in S.data. */
  data: OrgData;
  /** Every mill this person may see, and the same view of any of them. */
  mills: Mill[]; viewOf: (mill: Id) => View;
  /** The name of the company. */
  company: string;
}

const makeBase = (S: State): Base => ({ S, V: S.mill && S.data?.mills.length ? viewOf(S, S.mill) : null, t: (k) => T[S.lang][k], f: formats(S.lang), isId: S.lang === 'id' });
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
  const { S, V } = b;
  if (!V || !S.data) throw new Error('No company is open yet');
  return { ...b, V, data: V.data, mills: S.data.mills, viewOf: (mill) => viewOf(S, mill), company: S.orgs.find((o) => o.id === S.orgId)?.name ?? '' };
};
/** For every screen of an open company: { S, V, data, mills, t, f, isId }. */
export const useApp = (): App => asApp(useBase());
/** The same outside a component, for actions. */
export const getApp = (): App => asApp(base);
