// Every page of the app, in one list. Each has its own file, src/app/<address>/page.tsx.
// The menus, the keyboard letters, the back arrow and "who may open it" all read this list,
// so a new page is: the file, a line here, and its name in i18n.ts (`pages`).
import type { IconName } from '@/components/ui/Icon';
import type { View } from './view';

export type PageName =
  | 'home' | 'mill' | 'margin' | 'alerts' | 'history' | 'menu'
  | 'payments' | 'expenses' | 'advances' | 'orders'
  | 'approvals' | 'cash' | 'warnings' | 'changes'
  | 'permits' | 'tax'
  | 'settings' | 'mills' | 'stock' | 'team' | 'backup' | 'people' | 'two-step';

interface PageInfo {
  path: string;
  icon: IconName;
  /** The page above this one: where the back arrow goes when there is nothing to go back to. */
  parent?: PageName;
  /** The letter that opens it on a computer. */
  letter?: string;
  /** Who may open it. Left out: everyone. (The database decides what they can read and change.) */
  may?: (V: View) => boolean;
  /** How many things wait there. */
  waiting?: (V: View) => number;
}

const isOwner = (V: View) => V.canAt(null, 'settings');

export const PAGES: Record<PageName, PageInfo> = {
  home: { path: '/', icon: 'home', letter: 'O' },
  mill: { path: '/mill', icon: 'mill', parent: 'home', may: (V) => V.mills.length > 0 },
  margin: { path: '/margin', icon: 'coin', letter: 'U', may: (V) => V.money },
  alerts: { path: '/alerts', icon: 'bell', letter: 'A', waiting: (V) => V.alerts.length },
  history: { path: '/history', icon: 'list', parent: 'menu', letter: 'R', may: (V) => V.canSee('history') },
  menu: { path: '/menu', icon: 'more' },

  payments: { path: '/payments', icon: 'wallet', parent: 'menu', letter: 'B', may: (V) => V.money },
  expenses: { path: '/expenses', icon: 'book', parent: 'menu', letter: 'E', may: (V) => V.canSee('expensesSee') },
  advances: { path: '/advances', icon: 'sack', parent: 'menu', letter: 'K', may: (V) => V.canSee('advancesSee') },
  orders: { path: '/orders', icon: 'truck', parent: 'menu', letter: 'S', may: (V) => V.canSee('ordersSee') },

  approvals: { path: '/approvals', icon: 'ok', parent: 'menu', letter: 'P', may: (V) => V.canSee(V.limit || V.owner ? 'money' : 'approve'), waiting: (V) => V.ok.count },
  cash: { path: '/cash', icon: 'coin', parent: 'menu', letter: 'C', may: (V) => V.canSee('cashCount') },
  warnings: { path: '/warnings', icon: 'shield', parent: 'menu', letter: 'W', may: (V) => V.canSee('signals'), waiting: (V) => V.openSigns.length },
  changes: { path: '/changes', icon: 'list', parent: 'menu', letter: 'G', may: (V) => V.canSee('activity') },

  permits: { path: '/permits', icon: 'doc', parent: 'menu', letter: 'L', may: (V) => V.canSee('permitsSee'), waiting: (V) => V.urgentPermits.length },
  tax: { path: '/tax', icon: 'scale', parent: 'menu', letter: 'X', may: (V) => !!V.tax && V.money },

  settings: { path: '/settings', icon: 'gear', parent: 'menu' },
  mills: { path: '/settings/mills', icon: 'mill', parent: 'settings', may: isOwner },
  stock: { path: '/settings/stock', icon: 'sack', parent: 'settings', may: (V) => V.millsWhere('adjust').length > 0 },
  team: { path: '/settings/team', icon: 'more', parent: 'settings', may: isOwner },
  backup: { path: '/settings/backup', icon: 'book', parent: 'settings', may: isOwner },
  people: { path: '/settings/people', icon: 'doc', parent: 'settings', may: (V) => V.canSee('adjust') },
  'two-step': { path: '/settings/two-step', icon: 'shield', parent: 'settings' },
};

/** The menu, in groups: `label` is a word from i18n.ts. The phone shows these on the menu page, a computer on the left. */
export const GROUPS = [
  { label: 'moneyG', pages: ['payments', 'expenses', 'advances', 'orders'] },
  { label: 'watchT', pages: ['approvals', 'cash', 'warnings', 'changes'] },
  { label: 'legalT', pages: ['permits', 'tax'] },
] as const satisfies readonly { label: string; pages: readonly PageName[] }[];
/** The pages that the settings page lists. */
export const SETTINGS: readonly PageName[] = ['mills', 'stock', 'team', 'backup', 'people', 'two-step'];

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
