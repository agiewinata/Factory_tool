// Buyers' orders: what was delivered and what is left.
import type { Id, Order, OrgData } from '../types';
import { live, memo, n } from './basics.ts';
import { dayKey, daysBetween } from './time.ts';

export type OrderRow = Order & { deliveredKg: number; leftKg: number; done: boolean; daysLeft: number | null };

/** Orders with what was delivered and what is left, open ones first (soonest due), then done ones. */
export function orderRows(data: OrgData, millIds: Id[], now = Date.now()): OrderRow[] {
  return memo(data, 'ord|' + dayKey(now) + '|' + millIds.join(','), () => orderRowsNow(data, millIds, now));
}
function orderRowsNow(data: OrgData, millIds: Id[], now: number): OrderRow[] {
  const today = dayKey(now);
  const del = new Map((data.orderStatus || []).map((x) => [x.order_id, n(x.delivered_kg)]));
  for (const s of live(data.sales)) if (s._pending && s.order_id) del.set(s.order_id, (del.get(s.order_id) || 0) + n(s.kg));
  const rows = live(data.orders).filter((o) => millIds.includes(o.mill_id)).map((o) => {
    const delivered = del.get(o.id) || 0;
    const leftKg = Math.max(0, n(o.kg) - delivered);
    const done = !!o.closed_at || leftKg <= 0.05;
    return { ...o, deliveredKg: delivered, leftKg, done, daysLeft: o.due_on ? daysBetween(today, String(o.due_on).slice(0, 10)) : null };
  });
  const key = (o: OrderRow): number[] => [o.done ? 1 : 0, o.done ? -Date.parse(o.created_at) : o.due_on ? daysBetween(today, String(o.due_on).slice(0, 10)) : 1e6];
  return rows.sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1]; });
}
