// People: which roles may do what, and the short name of each person.
import type { Id, Membership, OrgData, Person, Role } from '../types';
import { live, memo, type Rows } from './basics.ts';

export type Can = keyof typeof CAN;

/** Which roles may do what on screen. The database enforces the same rules. */
export const CAN = {
  money: ['owner', 'manager', 'accountant', 'viewer'],
  buy: ['owner', 'manager', 'clerk'],
  buysSee: ['owner', 'manager', 'clerk', 'accountant', 'viewer'],
  mill: ['owner', 'manager', 'operator'],
  sell: ['owner', 'manager'],
  service: ['owner', 'manager', 'operator'],
  hide: ['owner', 'manager'],
  settings: ['owner'],
  tax: ['owner', 'accountant'],
  permitsSee: ['owner', 'manager', 'accountant', 'viewer'],
  permitsAdd: ['owner', 'manager'],
  stock: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  adjust: ['owner', 'manager'],
  payFarmer: ['owner', 'manager'],
  payBuyer: ['owner', 'manager', 'accountant'],
  history: ['owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer'],
  expensesSee: ['owner', 'manager', 'accountant', 'viewer'],
  expensesAdd: ['owner', 'manager', 'accountant'],
  advancesSee: ['owner', 'manager', 'clerk', 'accountant', 'viewer'],
  advancesAdd: ['owner', 'manager'],
  ordersSee: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  ordersAdd: ['owner', 'manager'],
  report: ['owner', 'manager', 'accountant', 'viewer'],
  approve: ['owner'],
  cashCount: ['owner', 'manager', 'accountant'],
  signals: ['owner', 'manager'],
  activity: ['owner'],
  farmersAdd: ['owner', 'manager', 'clerk', 'operator'],
  farmersEdit: ['owner', 'manager'],
  write: ['owner', 'manager', 'clerk', 'operator', 'accountant'],
  answer: ['owner'],
  photoSee: ['owner', 'manager', 'clerk', 'accountant', 'viewer'],
  tollIn: ['owner', 'manager', 'clerk'],
  tollMill: ['owner', 'manager', 'operator'],
  tollRunsSee: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  tollDeal: ['owner', 'manager'],
  tollOut: ['owner', 'manager'],
  tollFee: ['owner', 'manager', 'accountant'],
  qualitySee: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  qualityAdd: ['owner', 'manager', 'operator'],
  dryingSee: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  dryingAdd: ['owner', 'manager', 'operator'],
  harvest: ['owner', 'manager'],
  remind: ['owner', 'manager'],
  credit: ['owner'],
  bank: ['owner'],
  devices: ['owner'],
  import: ['owner'],
};
/** The roles a person holds for a mill, from their membership rows. */
export function rolesFor(memberships: Rows<Membership>, email: string, orgId: Id | null, millId: Id | null): Role[] {
  return live(memberships).filter((m) => m.org_id === orgId && m.email === email && (m.mill_id == null || m.mill_id === millId)).map((m) => m.role);
}
export const can = (roles: Role[], what: Can): boolean => roles.some((r) => CAN[what].includes(r));

/** user id -> a short name (the part of their email before the @). */
export function peopleNames(data: OrgData): Map<Id, string> {
  return memo(data, 'people', () => new Map((data.people || []).concat((data.activity || []).map((a) => ({ user_id: a.user_id, email: a.email }) as Person))
    .filter((p) => p.user_id && p.email).map((p) => [p.user_id, p.email.split('@')[0]])));
}
