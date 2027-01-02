// Every page of the app, in one list. Each has its own file, src/app/<address>/page.tsx.
// The menus, the keyboard letters, the back arrow and "who may open it" all read this list,
// so a new page is: the file, a line here and in GROUPS, and its name in lib/words (`pages`).
import type { IconName } from '@/components/ui/Icon';
import type { View } from './view';

export type PageName =
  | 'overview' | 'home' | 'mill' | 'alerts' | 'reports' | 'menu'
  | 'history' | 'farmers' | 'harvest' | 'stock'
  | 'toll' | 'drying' | 'quality'
  | 'books' | 'bank' | 'payments' | 'buyers' | 'expenses' | 'cash' | 'advances' | 'margin' | 'orders' | 'approvals'
  | 'warnings' | 'changes'
  | 'permits' | 'tax'
  | 'settings' | 'mills' | 'team' | 'backup' | 'people' | 'devices' | 'import' | 'two-step';

interface PageInfo {
  path: string;
  icon: IconName;
  /** The page above this one: where the back arrow goes when there is nothing to go back to. */
  parent?: PageName;
  /** The letter that opens it on a computer. */
  letter?: string;
  /** It is about the whole company, not about the open mill. */
  company?: true;
  /** Who may open it. Left out: everyone. (The database decides what they can read and change.) */
  may?: (V: View) => boolean;
  /** How many things wait there. */
  waiting?: (V: View) => number;
}

const isOwner = (V: View) => V.canAll('settings');

export const PAGES: Record<PageName, PageInfo> = {
  overview: { path: '/overview', icon: 'grid', parent: 'home', letter: 'M', company: true, may: (V) => V.many },
  home: { path: '/', icon: 'home', letter: 'O' },
  mill: { path: '/mill', icon: 'mill', parent: 'home', letter: 'D' },
  alerts: { path: '/alerts', icon: 'bell', letter: 'A', waiting: (V) => V.alerts.length },
  reports: { path: '/reports', icon: 'chat', parent: 'menu', letter: 'N', waiting: (V) => (V.owner ? V.reports.filter((r) => !r.done_at).length : 0) },
  menu: { path: '/menu', icon: 'more' },

  history: { path: '/history', icon: 'list', parent: 'menu', letter: 'R', may: (V) => V.canSee('history') },
  farmers: { path: '/farmers', icon: 'people', parent: 'menu', letter: 'F', may: (V) => V.canSee('buysSee') },
  harvest: { path: '/harvest', icon: 'calendar', parent: 'menu', letter: 'V', may: (V) => V.canSee('harvest'), waiting: (V) => V.calls },
  stock: { path: '/settings/stock', icon: 'store', parent: 'menu', letter: 'H', may: (V) => V.canSee('adjust') },

  toll: { path: '/toll', icon: 'swap', parent: 'menu', letter: 'T' },
  drying: { path: '/drying', icon: 'flame', parent: 'menu', letter: 'Y', may: (V) => V.canSee('dryingSee') },
  quality: { path: '/quality', icon: 'grain', parent: 'menu', letter: 'Q', may: (V) => V.canSee('qualitySee') },

  books: { path: '/books', icon: 'book', parent: 'menu', letter: 'J', may: (V) => V.money },
  bank: { path: '/bank', icon: 'bank', parent: 'menu', may: (V) => V.canSee('bank') },
  payments: { path: '/payments', icon: 'wallet', parent: 'menu', letter: 'B', may: (V) => V.money },
  buyers: { path: '/buyers', icon: 'buyer', parent: 'menu', letter: 'I', may: (V) => V.money, waiting: (V) => V.lateBuyers },
  expenses: { path: '/expenses', icon: 'receipt', parent: 'menu', letter: 'E', may: (V) => V.canSee('expensesSee') },
  cash: { path: '/cash', icon: 'cash', parent: 'menu', letter: 'C', may: (V) => V.canSee('cashCount') },
  advances: { path: '/advances', icon: 'sack', parent: 'menu', letter: 'K', may: (V) => V.canSee('advancesSee') },
  margin: { path: '/margin', icon: 'calc', letter: 'U', may: (V) => V.money },
  orders: { path: '/orders', icon: 'truck', parent: 'menu', letter: 'S', may: (V) => V.canSee('ordersSee') },
  approvals: { path: '/approvals', icon: 'ok', parent: 'menu', letter: 'P', may: (V) => V.canSee(V.limit || V.owner ? 'money' : 'approve'), waiting: (V) => V.ok.count },

  warnings: { path: '/warnings', icon: 'shield', parent: 'menu', letter: 'W', may: (V) => V.canSee('signals'), waiting: (V) => V.openSigns.length },
  changes: { path: '/changes', icon: 'clock', parent: 'menu', letter: 'G', may: (V) => V.canSee('activity') },

  permits: { path: '/permits', icon: 'doc', parent: 'menu', letter: 'L', may: (V) => V.canSee('permitsSee'), waiting: (V) => V.urgentPermits.length },
  tax: { path: '/tax', icon: 'scale', parent: 'menu', letter: 'X', company: true, may: (V) => !!V.tax && V.money },

  settings: { path: '/settings', icon: 'gear', parent: 'menu', company: true },
  mills: { path: '/settings/mills', icon: 'mill', parent: 'settings', may: isOwner },
  team: { path: '/settings/team', icon: 'people', parent: 'settings', may: isOwner },
  backup: { path: '/settings/backup', icon: 'book', parent: 'settings', company: true, may: isOwner },
  people: { path: '/settings/people', icon: 'doc', parent: 'settings', may: (V) => V.canSee('adjust') },
  devices: { path: '/settings/devices', icon: 'scale', parent: 'settings', may: isOwner },
  import: { path: '/settings/import', icon: 'sheet', parent: 'settings', may: isOwner },
  'two-step': { path: '/settings/two-step', icon: 'shield', parent: 'settings', company: true },
};

/** The menu, in groups: `label` is a word from lib/words. The phone shows it on the menu page, a computer on the left. */
export const GROUPS = [
  { label: 'booksG', pages: ['history', 'farmers', 'harvest', 'stock', 'mill'] },
  { label: 'workG', pages: ['toll', 'drying', 'quality'] },
  { label: 'moneyG', pages: ['books', 'bank', 'payments', 'buyers', 'expenses', 'cash', 'advances', 'margin', 'orders', 'approvals'] },
  { label: 'watchT', pages: ['warnings', 'changes'] },
  { label: 'legalT', pages: ['permits', 'tax'] },
] as const satisfies readonly { label: string; pages: readonly PageName[] }[];
/** What stands above the groups on a computer. */
export const FIRST: readonly PageName[] = ['overview', 'home', 'alerts', 'reports'];
/** The menu at the bottom of the phone, around the big +. */
export const TABS = ['home', 'margin', 'alerts', 'menu'] as const satisfies readonly PageName[];
/** The pages that the settings page lists. */
export const SETTINGS: readonly PageName[] = ['mills', 'team', 'devices', 'import', 'backup', 'people', 'two-step'];

const names = Object.keys(PAGES) as PageName[];
const byPath = new Map(names.map((name) => [PAGES[name].path, name]));
const byLetter = new Map(names.filter((name) => PAGES[name].letter).map((name) => [PAGES[name].letter!.toLowerCase(), name]));

/** The page at an address, with or without the slash at the end; undefined when there is none. */
export const pageAt = (address: string) => byPath.get(address.replace(/\/+$/, '') || '/');
export const pageForLetter = (letter: string) => byLetter.get(letter.toLowerCase());
export const mayOpen = (V: View, name: PageName) => PAGES[name].may?.(V) ?? true;

/** This page and the ones above it: ['team', 'settings', 'menu']. */
export function trail(name: PageName): PageName[] {
  const { parent } = PAGES[name];
  return parent ? [name, ...trail(parent)] : [name];
}
