// Changing a saved record with one tap: delete, paid, approved, serviced. These need signal, and each says what happened.
// Forms are in save-forms.ts. The database checks every one of these again: who may do it, and whether the numbers make sense.
import { askFirst, closeSheet, errMsg, toast } from './actions';
import { shortName, type AnyRecord, type LineTable } from './lines';
import * as M from './model';
import * as records from './records';
import { refresh, sendOutbox } from './refresh';
import { getApp, getBase } from './store';
import type { How, Id, Membership } from './types';

const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);
const nowIso = () => new Date().toISOString();
type Values = Record<string, unknown>;

export const sendNow = () => { sendOutbox(); };

/** Changes one record and says so; `undo` puts these values back. Says why when it is refused. */
async function change(table: records.Table, id: Id, values: Values, done: string, undo?: Values) {
  try {
    await records.change(table, id, values);
    toast(done, undo && (() => change(table, id, undo, t('undone'))));
    await refresh({ force: true });
  } catch (e) { toast(errMsg(e)); }
}

// ------------------------------------------------------------ deleting

/** Deletes a record after asking. It is hidden, never removed for good, but it cannot come back on the lists. */
export function hideRecord(table: LineTable, r: AnyRecord) {
  askFirst({
    title: t('hideQ')(shortName(getApp(), table, r)), text: t(HIDE_WHY[table] ?? 'hideS'), yes: t('hide'), bad: true,
    run: () => { closeSheet(); change(table, r.id, { deleted_at: nowIso() }, t('hidden')); },
  });
}
/** What deleting does, where it is not "stock and profit are worked out again". */
const HIDE_WHY: Partial<Record<LineTable, 'hideTruckS' | 'hideCashS' | 'hideOrderS'>> = { gate_visits: 'hideTruckS', expenses: 'hideCashS', advances: 'hideCashS', cash_counts: 'hideCashS', orders: 'hideOrderS' };
export function hidePermit(p: M.PermitRow) {
  askFirst({ title: t('hideQ')(p.name), yes: t('hide'), bad: true, run: () => change('permits', p.id, { deleted_at: nowIso() }, t('hidden')) });
}
export function hidePayment(id: Id, what: string) {
  askFirst({ title: t('hidePartQ')(what), text: t('hidePartS'), yes: t('hide'), bad: true, run: () => change('payments', id, { deleted_at: nowIso() }, t('hidden')) });
}

// ------------------------------------------------------------ paying

const PAID_TABLE = { buy: 'paddy_purchases', sell: 'sales' } as const;
/**
 * Pays receipts of one farmer or gets them paid by one buyer, the oldest first. What is less than a whole receipt is written down
 * as a part. Throws when the server refuses; what was already written down before that stays.
 */
export async function pay(side: 'buy' | 'sell', rows: M.OwedRow[], amount: number, how: How) {
  let left = amount;
  try {
    for (const r of rows) {
      if (left <= 0) break;
      if (left >= r.payable) await records.change(PAID_TABLE[side], r.id, { paid: true, paid_how: how });
      else await records.add('payments', { mill_id: r.mill_id, [side === 'buy' ? 'purchase_id' : 'sale_id']: r.id, amount_rp: left, how });
      left -= Math.min(left, r.payable);
    }
  } finally { await refresh({ force: true }); }
}
/** For a receipt that was marked as paid by mistake. */
export const unpay = (side: 'buy' | 'sell', id: Id) => change(PAID_TABLE[side], id, { paid: false }, t('unpaidOk'));

// ------------------------------------------------------------ the owner's yes, services, orders

export const approve = (table: 'advances' | 'expenses' | 'pay', id: Id) =>
  (table === 'pay' ? change('paddy_purchases', id, { pay_ok_at: nowIso() }, t('okDone')) : change(table, id, { approved_at: nowIso() }, t('okDone')));
export function refuseRecord(table: 'advances' | 'expenses', r: AnyRecord) {
  askFirst({ title: t('okNoQ')(shortName(getApp(), table, r)), text: t('okNoS'), yes: t('okNo'), bad: true, run: () => change(table, r.id, { deleted_at: nowIso() }, t('okRefused')) });
}
export function markServiced(id: Id) {
  const { V, data } = getApp(), before = data.machines.find((m) => m.id === id)?.last_service_on;
  return change('machines', id, { last_service_on: V.day }, t('servicedOk'), before ? { last_service_on: String(before).slice(0, 10) } : undefined);
}
export function closeOrder(o: M.OrderRow) {
  const { f } = getBase();
  askFirst({ title: t('closeQ'), text: t('closeS')(f.kilos(o.leftKg)), yes: t('closeOrder'), run: () => { closeSheet(); change('orders', o.id, { closed_at: nowIso() }, t('closed')); } });
}

// ------------------------------------------------------------ people and rules

/** Erases a farmer's or buyer's phone number and village (UU PDP). */
export function erasePerson(table: 'farmers' | 'buyers', p: { id: Id; name: string }) {
  const nothing = table === 'farmers' ? { phone: null, village: null } : { phone: null };
  askFirst({ title: t('pdpQ')(p.name), text: t('pdpQS'), yes: t('pdpErase'), bad: true, run: () => change(table, p.id, nothing, t('pdpDone')) });
}
export function removeMember(m: Membership) {
  askFirst({
    title: t('removeQ')(m.name || m.email), text: t('removeS'), yes: t('remove'), bad: true,
    run: async () => {
      closeSheet();
      try { await records.remove('memberships', m.id!); toast(t('removed')); await refresh({ force: true }); } catch (e) { toast(errMsg(e)); }
    },
  });
}
export const togglePhotoRule = (m: { id: Id; need_photo?: boolean }) => change('mills', m.id, { need_photo: !m.need_photo }, t('setSaved'));
