// The demo only: adding and changing records the way the database does it, with the times, names and sums it fills in by itself.
import { problem } from './api';
import { cashExpected, effects, n, type Row } from './preview-rules';
import type { Sample } from './preview-seed';
import type { Activity, Id, Person } from './types';

const DAY = 86400000;
/** For each address: its table in the database, and its list in the company's data. */
export const RECORDS: Record<string, [table: string, list: string]> = {
  gate: ['gate_visits', 'gate'], purchases: ['paddy_purchases', 'buys'], milling: ['milling_runs', 'runs'], sales: ['sales', 'sales'], stock: ['stock_adjustments', 'adj'],
  farmers: ['farmers', 'farmers'], buyers: ['buyers', 'buyers'], expenses: ['expenses', 'expenses'], advances: ['advances', 'advances'], orders: ['orders', 'orders'],
  cash: ['cash_counts', 'cash'], machines: ['machines', 'machines'], mills: ['mills', 'mills'], team: ['memberships', 'members'], permits: ['permits', 'permits'],
  notices: ['notices', 'notices'], files: ['files', 'files'],
};
/** Who does something, and when. */
export interface Moment { at: string; who: Person }

export function recordsOf({ data }: Sample) {
  const lists = data as unknown as Record<string, Row[]>;
  /** Every record by its id, so finding one among thousands takes no time. */
  const known = new Map<Id, Row>(Object.values(RECORDS).flatMap(([, list]) => lists[list].map((r) => [r.id, r])));

  /** Paid when it was written down, or (`paid_at`) already before it was written down again. */
  const paidNow = (r: Row, now: string) => ({ paid: !!r.paid, paid_at: r.paid ? r.paid_at || now : null, paid_how: r.paid ? r.paid_how || 'cash' : null });
  /** An amount above the limit of the mill waits for the owner's yes. */
  const approval = (r: Row, { at, who }: Moment) => {
    const limit = n(known.get(r.mill_id)?.approve_over_rp), waits = !!limit && who.user_id !== 'demo-owner' && n(r.amount_rp) > limit && r.kind !== 'repay';
    return { approved_at: waits ? null : at, approved_by: waits ? null : who.user_id };
  };
  /** What the database fills in by itself on a new record. */
  const FILL_IN: Record<string, (r: Row, m: Moment) => Row> = {
    purchases: (r, { at }) => {
      const net_kg = n(r.gross_kg) - n(r.deduction_kg), total_rp = Math.round(net_kg * n(r.price_per_kg)), owes = n(data.advBal.find((x) => x.farmer_id === r.farmer_id)?.left_rp);
      return { net_kg, total_rp, advance_rp: Math.max(0, Math.min(n(r.advance_rp), owes, total_rp)), ...paidNow(r, at) };
    },
    sales: (r, { at }) => ({ item: r.item || 'rice', total_rp: Math.round(n(r.kg) * n(r.price_per_kg)), ...paidNow(r, at) }),
    advances: approval, expenses: approval, cash: (r, { at }) => cashExpected(data, r, at), notices: (r, { who }) => ({ author: r.author ?? who.email.split('@')[0] }),
  };

  /** A record that is written down again: the wrong one is put away, and the right one keeps its time and the time it was paid. */
  function takePlace(name: string, { replaces }: Row, m: Moment): Row {
    if (!replaces) return {};
    const { created_at, paid_at } = change(name, replaces, { deleted_at: m.at }, m);
    return { created_at, paid_at };
  }
  function add(name: string, { age_s, ...sent }: Row, m: Moment): Row {
    const [table, list] = RECORDS[name], old = known.get(sent.id);
    if (old) return old;
    const row: Row = { created_at: m.at, ...sent, ...takePlace(name, sent, m), created_by: m.who.user_id, updated_at: m.at };
    Object.assign(row, FILL_IN[name]?.(row, m));
    lists[list].push(row);
    known.set(row.id, row);
    effects(data, table, row, 1);
    return row;
  }

  /** Times and names that the server sets itself, whatever was sent. */
  const setByServer = (sent: Row, { at, who }: Moment): Row => ({
    ...(sent.paid ? { paid_at: at, paid_how: sent.paid_how || 'cash' } : {}),
    ...('approved_at' in sent ? { approved_at: at, approved_by: who.user_id } : {}),
    ...('pay_ok_at' in sent ? { pay_ok_at: at, pay_ok_by: who.user_id } : {}),
    ...('reply' in sent ? { replied_at: at } : {}),
    ...(sent.done_at && !sent.done_by ? { done_by: who.email.split('@')[0] } : {}),
  });
  /** The list of changes, newest first: 30 days of it, like the server gives. */
  function log(change: Pick<Activity, 'table_name' | 'row_id' | 'fields' | 'changed'>, { at, who }: Moment) {
    if (Date.parse(at) < Date.now() - 30 * DAY) return;
    data.activity.unshift({ id: (data.activity[0]?.id ?? 0) + 1, action: 'UPDATE', at, ...who, ...change });
  }
  function change(name: string, id: Id, sent: Row, m: Moment): Row {
    const [table] = RECORDS[name], row = known.get(id);
    if (!row) throw problem(403, { code: '42501', message: 'not allowed' });
    const old = { ...row };
    Object.assign(row, sent, setByServer(sent, m), { updated_at: m.at });
    if (sent.deleted_at && !old.deleted_at) effects(data, table, old, -1);
    if (table === 'advances' && 'approved_at' in sent && !old.approved_at) effects(data, table, row, 1);
    log({ table_name: table, row_id: id, fields: old, changed: Object.keys(sent) }, m);
    return row;
  }
  return { add, change };
}
