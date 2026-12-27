// Changing a saved record with one tap: delete, paid, approved, serviced. These need signal, and each says what happened.
// Forms are in save-forms.ts. The database checks every one of these again: who may do it, and whether the numbers make sense.
import { askFirst, closeSheet, errMsg, openForm, toast } from './actions';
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

/** Changes one record and says so (unless `done` is ''); `undo` puts these values back. Says why when it is refused. */
async function change(table: records.Table, id: Id, values: Values, done: string, undo?: Values) {
  try {
    await records.change(table, id, values);
    if (done) toast(done, undo && (() => change(table, id, undo, t('undone'))));
    await refresh({ force: true });
  } catch (e) { toast(errMsg(e)); }
}

// ------------------------------------------------------------ deleting

const BACK = { deleted_at: null };
/** Can deleting this be undone for a few minutes? Not when later sums went on from it (see db/13_corrections.sql). */
const undoable = (table: LineTable, r: AnyRecord & { advance_rp?: number; kind?: string }) => !['cash_counts', 'orders', 'gate_visits'].includes(table) && !Number(r.advance_rp) && r.kind !== 'repay';
const hide = (table: records.Table, id: Id, back = true, done: string = t('hidden')) => change(table, id, { deleted_at: nowIso() }, done, back ? BACK : undefined);

/** Deletes a record after asking. It is hidden, never removed for good, and for a few minutes it can come back. */
export function hideRecord(table: LineTable, r: AnyRecord) {
  askFirst({
    title: t('hideQ')(shortName(getApp(), table, r)), text: t(HIDE_WHY[table] ?? 'hideS'), yes: t('hide'), bad: true,
    run: () => { closeSheet(); hide(table, r.id, undoable(table, r)); },
  });
}
/** What deleting does, where it is not "stock and profit are worked out again". */
const HIDE_WHY: Partial<Record<LineTable, 'hideCashS' | 'hideOrderS'>> = { expenses: 'hideCashS', advances: 'hideCashS', cash_counts: 'hideCashS', orders: 'hideOrderS' };
/** A truck that left without selling its paddy goes out of the queue. */
export function truckLeft(v: M.GateRow) {
  askFirst({ title: t('truckLeftQ')(v.plate), yes: t('truckLeftYes'), run: () => hide('gate_visits', v.id, false, t('truckGone')) });
}
export function hidePermit(p: M.PermitRow) {
  askFirst({ title: t('hideQ')(p.name), yes: t('hide'), bad: true, run: () => hide('permits', p.id) });
}
export function hidePayment(id: Id, what: string) {
  askFirst({ title: t('hidePartQ')(what), text: t('hidePartS'), yes: t('hide'), bad: true, run: () => hide('payments', id, false) });
}

// ------------------------------------------------------------ paying

const PAID_TABLE = { buy: 'paddy_purchases', sell: 'sales' } as const;
/** One thing that was written down while paying, and the values that take it back. */
type Step = [table: records.Table, id: Id, back: Values];
/**
 * Pays receipts of one farmer or gets them paid by one buyer, the oldest first. What is less than a whole receipt is written down
 * as a part. Throws when the server refuses; what was already written down before that stays. Gives back how to undo all of it.
 */
export async function pay(side: 'buy' | 'sell', rows: M.OwedRow[], amount: number, how: How): Promise<() => Promise<void>> {
  const table = PAID_TABLE[side], steps: Step[] = [];
  let left = amount;
  try {
    for (const r of rows) {
      if (left <= 0) break;
      if (left >= r.payable) {
        await records.change(table, r.id, { paid: true, paid_how: how });
        steps.push([table, r.id, { paid: false }]);
      } else {
        const part = await records.add('payments', { mill_id: r.mill_id, [side === 'buy' ? 'purchase_id' : 'sale_id']: r.id, amount_rp: left, how });
        steps.push(['payments', part.id, { deleted_at: nowIso() }]);
      }
      left -= Math.min(left, r.payable);
    }
  } finally { await refresh({ force: true }); }
  return () => takeBack(steps);
}
async function takeBack(steps: Step[]) {
  try {
    for (const [table, id, back] of [...steps].reverse()) await records.change(table, id, back);
    toast(t('undone'));
  } catch (e) { toast(errMsg(e)); }
  await refresh({ force: true });
}
/** For a receipt that was marked as paid by mistake. Parts that were paid before it stay. */
export const unpay = (side: 'buy' | 'sell', id: Id) => change(PAID_TABLE[side], id, { paid: false }, t('unpaidOk'));

// ------------------------------------------------------------ the owner's yes, services, orders

/** What waits for the owner: an advance, an expense, or paying a purchase. */
export type Waiting = 'advances' | 'expenses' | 'pay';
export const tableOf = (kind: Waiting) => (kind === 'pay' ? 'paddy_purchases' as const : kind);
const yes = (kind: Waiting, at: string | null) => ({ [kind === 'pay' ? 'pay_ok_at' : 'approved_at']: at });

export const approve = (kind: Waiting, id: Id, done: string = t('okDone')) => change(tableOf(kind), id, yes(kind, nowIso()), done, yes(kind, null));
/** Takes back a yes or a no of a moment ago. */
export const undecide = (kind: Waiting, id: Id, was: 'yes' | 'no') => change(tableOf(kind), id, was === 'yes' ? yes(kind, null) : kind === 'pay' ? { pay_no_why: null } : BACK, '');
/** An advance or expense that is refused goes away. A purchase stays, and the form asks why it should not be paid. */
export function refuse(kind: Waiting, r: AnyRecord) {
  if (kind === 'pay') { openForm('refuse', r.id); return; }
  askFirst({ title: t('okNoQ')(shortName(getApp(), kind, r)), text: t('okNoS'), yes: t('okNo'), bad: true, run: () => hide(kind, r.id, true, t('okRefused')) });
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
