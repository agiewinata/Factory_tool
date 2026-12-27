// What needs the owner's yes: advances, expenses and payments above the limit.
import type { Advance, Expense, Id, OrgData, Purchase } from '../types';
import { live, memo, n, type Dated } from './basics.ts';

/** `no`: purchases that the owner does not want paid yet. */
export interface Approvals { adv: Advance[]; exp: Expense[]; pay: Purchase[]; no: Purchase[]; count: number }

/** An advance or expense the owner has not approved yet (rows saved before approvals existed have no field). */
export const waiting = (r: { approved_at?: string | null }): boolean => r.approved_at === null;

/** Does paying this purchase need the owner's yes first? Also when the owner said no before; that no also stops the owner (`boss`). */
export function needsPayOk(r: Partial<Purchase>, limit: number | null | undefined, boss = false): boolean {
  if (r.paid || r.pay_ok_at) return false;
  return !!r.pay_no_why || (!boss && !!limit && n(r.total_rp ?? n(r.net_kg) * n(r.price_per_kg)) - n(r.advance_rp) > limit);
}

/** What waits for the owner: advances, expenses and payments above the limit. */
export function approvals(data: OrgData, millIds: Id[], limit: number | null | undefined): Approvals {
  return memo(data, 'ok|' + limit + '|' + millIds.join(','), () => approvalsNow(data, millIds, limit));
}
function approvalsNow(data: OrgData, millIds: Id[], limit: number | null | undefined): Approvals {
  const inIds = (r: { mill_id: Id | null }) => millIds.includes(r.mill_id!);
  const adv = live(data.advances).filter((a) => waiting(a) && !a._pending && (a.mill_id == null || inIds(a)));
  const exp = live(data.expenses).filter((e) => waiting(e) && !e._pending && inIds(e));
  const open = new Map([...live(data.owedBuys || []), ...live(data.buys || [])].filter((r) => inIds(r) && !r._pending && needsPayOk(r, limit)).map((r) => [r.id, r]));
  const said = [...open.values()], pay = said.filter((r) => !r.pay_no_why), no = said.filter((r) => r.pay_no_why);
  const by = (a: Dated, b: Dated) => (a.created_at < b.created_at ? -1 : 1);
  return { adv: adv.sort(by), exp: exp.sort(by), pay: pay.sort(by), no: no.sort(by), count: adv.length + exp.length + pay.length };
}
