// Every page of the app, in one list. Each has its own file, src/app/<address>/page.tsx.
// The menus, the back arrow and "who may open it" all read this list,
// so a new page is: the file, a line here, and its name in the words (`pages` in lib/words).
import type { IconName } from '@/components/ui/Icon';
import type { View } from './view';

export type PageName =
  | 'home' | 'profit' | 'alerts' | 'menu' | 'mill'
  | 'history' | 'stock' | 'changes'
  | 'payments' | 'expenses' | 'cash' | 'advances' | 'margin'
  | 'farmers' | 'farmer' | 'buyers' | 'buyer' | 'orders'
  | 'approvals' | 'permits' | 'tax'
  | 'settings' | 'mills' | 'rules' | 'team' | 'backup' | 'people' | 'two-step';

interface PageInfo {
  path: string;
  icon: IconName;
  /** The page above this one: where the back arrow goes when there is nothing to go back to. */
  parent?: PageName;
  /** Who may open it. Left out: everyone. (The database decides what they can read and change.) */
  may?: (V: View) => boolean;
  /** How many things wait there. */
  waiting?: (V: View) => number;
}

const isOwner = (V: View) => V.canAt(null, 'settings');
const money = (V: View) => V.money;

export const PAGES: Record<PageName, PageInfo> = {
  home: { path: '/', icon: 'home' },
  profit: { path: '/profit', icon: 'profit', may: money },
  alerts: { path: '/alerts', icon: 'bell', waiting: (V) => V.needs.reduce((n, need) => n + need.items.length, 0) },
  menu: { path: '/menu', icon: 'menu' },
  mill: { path: '/mill', icon: 'mill', parent: 'home', may: (V) => V.mills.length > 0 },

  history: { path: '/history', icon: 'history', parent: 'menu', may: (V) => V.canSee('history') },
  stock: { path: '/stock', icon: 'stock', parent: 'menu', may: (V) => V.canSee('stock') },
  changes: { path: '/changes', icon: 'changes', parent: 'menu', may: (V) => V.canSee('activity') },

  payments: { path: '/payments', icon: 'payments', parent: 'menu', may: money },
  expenses: { path: '/expenses', icon: 'expenses', parent: 'menu', may: (V) => V.canSee('expensesSee') },
  cash: { path: '/cash', icon: 'cash', parent: 'menu', may: (V) => V.canSee('cashCount') },
  advances: { path: '/advances', icon: 'advances', parent: 'menu', may: (V) => V.canSee('advancesSee') },
  margin: { path: '/margin', icon: 'calc', parent: 'menu', may: money },
  approvals: { path: '/approvals', icon: 'approvals', parent: 'menu', may: (V) => V.canSee(V.limit || V.owner ? 'money' : 'approve') },

  farmers: { path: '/farmers', icon: 'farmer', parent: 'menu', may: (V) => V.canSee('advancesSee') },
  farmer: { path: '/farmer', icon: 'farmer', parent: 'farmers', may: (V) => V.canSee('advancesSee') },
  buyers: { path: '/buyers', icon: 'buyer', parent: 'menu', may: money },
  buyer: { path: '/buyer', icon: 'buyer', parent: 'buyers', may: money },
  orders: { path: '/orders', icon: 'orders', parent: 'menu', may: (V) => V.canSee('ordersSee') },

  permits: { path: '/permits', icon: 'permits', parent: 'menu', may: (V) => V.canSee('permitsSee') },
  tax: { path: '/tax', icon: 'tax', parent: 'menu', may: (V) => !!V.tax && V.money },

  settings: { path: '/settings', icon: 'settings', parent: 'menu' },
  mills: { path: '/settings/mills', icon: 'mill', parent: 'settings', may: isOwner },
  rules: { path: '/settings/rules', icon: 'rules', parent: 'settings', may: isOwner },
  team: { path: '/settings/team', icon: 'team', parent: 'settings', may: isOwner },
  backup: { path: '/settings/backup', icon: 'backup', parent: 'settings', may: isOwner },
  people: { path: '/settings/people', icon: 'privacy', parent: 'settings', may: (V) => V.canSee('adjust') },
  'two-step': { path: '/settings/two-step', icon: 'key', parent: 'settings' },
};

/** The menu, in groups: `label` is a word from lib/words. The phone shows these on the menu page, a computer on the left. */
export const GROUPS = [
  { label: 'booksG', pages: ['history', 'stock', 'changes'] },
  { label: 'moneyG', pages: ['payments', 'expenses', 'cash', 'advances', 'margin', 'approvals'] },
  { label: 'peopleG', pages: ['farmers', 'buyers', 'orders'] },
  { label: 'legalT', pages: ['permits', 'tax'] },
] as const satisfies readonly { label: string; pages: readonly PageName[] }[];
/** The pages that the settings page lists. */
export const SETTINGS: readonly PageName[] = ['mills', 'rules', 'team', 'backup', 'people', 'two-step'];

const byPath = new Map((Object.keys(PAGES) as PageName[]).map((name) => [PAGES[name].path, name]));

/** The page at an address, with or without the slash at the end; undefined when there is none. */
export const pageAt = (address: string) => byPath.get(address.replace(/\/+$/, '') || '/');
export const mayOpen = (V: View, name: PageName) => PAGES[name].may?.(V) ?? true;

/** This page and the ones above it: ['team', 'settings', 'menu']. */
export function trail(name: PageName): PageName[] {
  const { parent } = PAGES[name];
  return parent ? [name, ...trail(parent)] : [name];
}
