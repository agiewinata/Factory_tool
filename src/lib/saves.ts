// Everything that writes a record. New records go through the outbox on this phone (queue), so they also work
// with no signal; changes to saved records (paid, approve, delete, settings) need signal.
// The database checks every one of these again: who may do it, and whether the numbers make sense.
import { closeSheet, errMsg, refuse, setMill, toast } from './actions';
import * as M from './model';
import { goTo } from './nav';
import { queue } from './outbox';
import * as records from './records';
import { refresh, sendOutbox, showPending } from './refresh';
import { getApp, getBase, set } from './store';
import type { Values } from '@/components/ui/Form';
import type { How, Id, Item, Machine, Mill } from './types';

export const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);
const num = (x: string | null | undefined) => (x === '' || x == null ? null : Number(x));
export const today = () => M.dayKey(Date.now());
const nowIso = () => new Date().toISOString();
/** The company and the mill that are open: everything that is written down is for these. */
export const org = () => getApp().S.orgId!;
export const mill = () => getApp().V.mill.id;

export const sendNow = () => { sendOutbox(); };

/** After queue(): the record is safe on this phone, so the form is free again at once. Sending goes on by itself. */
export function savedHere(message: string = t('setSaved')): 'queued' {
  toast(message);
  showPending();
  sendOutbox();
  return 'queued';
}

/** A change to a saved record, with the message to show. Says why when it is refused, and gives back whether it was done. */
export async function change(table: records.Table, id: Id, values: Record<string, unknown>, done: string, force = true): Promise<boolean> {
  try {
    await records.change(table, id, values);
    toast(done);
    await refresh({ force });
    return true;
  } catch (e) { toast(errMsg(e)); return false; }
}

// ------------------------------------------------------------ one tap

/** Deletes a record (it is hidden, never removed for good). */
export const hideRecord = async (table: records.Table, id: Id) => confirm(t('hideQ')) && change(table, id, { deleted_at: nowIso() }, t('hidden'), false);
export const markPaid = (table: 'paddy_purchases' | 'sales', id: Id, how: How) => change(table, id, { paid: true, paid_how: how }, t('paidOk'), false);
export const markServiced = (machineId: Id) => change('machines', machineId, { last_service_on: getApp().V.day }, t('servicedOk'), false);
export async function closeOrder(id: Id) {
  if (confirm(t('closeQ'))) await change('orders', id, { closed_at: nowIso() }, t('closed'));
}
/** The owner says yes to an advance, an expense, or paying a farmer above the limit. */
export function approve(table: 'advances' | 'expenses' | 'pay', id: Id) {
  return table === 'pay' ? change('paddy_purchases', id, { pay_ok_at: nowIso() }, t('okDone')) : change(table, id, { approved_at: nowIso() }, t('okDone'));
}
export async function refuseRecord(table: 'advances' | 'expenses', id: Id) {
  if (confirm(t('okNoQ'))) await change(table, id, { deleted_at: nowIso() }, t('okRefused'));
}
export const togglePhotoRule = (m: Mill) => change('mills', m.id, { need_photo: !m.need_photo }, t('setSaved'));
/** Erases a farmer's or buyer's phone number and village (UU PDP). */
export async function erasePerson(table: 'farmers' | 'buyers', id: Id) {
  if (confirm(t('pdpQ'))) await change(table, id, table === 'farmers' ? { phone: null, village: null } : { phone: null }, t('pdpDone'));
}
export async function removeMember(id: Id) {
  if (!confirm(t('remove') + '?')) return;
  try { await records.remove('memberships', id); await refresh(); } catch (e) { toast(errMsg(e)); }
}

// ------------------------------------------------------------ settings

export async function saveMill(id: Id, v: Values) {
  const whole = (x: string) => Math.round(num(x)!);
  await records.change('mills', id, {
    name: v.name.trim(), capacity_t_day: num(v.capacity_t_day), milling_cost_per_kg: whole(v.milling_cost_per_kg), byproduct_per_kg: whole(v.byproduct_per_kg),
    hpp_per_kg: whole(v.hpp_per_kg), het_per_kg: whole(v.het_per_kg), lat: num(v.lat), lon: num(v.lon),
  });
  set({ calc: null });
}
/** The add-mill sheet: the new mill can start with the settings and machines of the open one. */
export async function addMillLike(v: Values): Promise<'done'> {
  const { V, data, mills } = getApp();
  const name = v.name.trim(), cap = num(v.capacity_t_day);
  if (!name) throw refuse(t('nameNeeded'));
  if (!(cap! > 0)) throw refuse(t('mustPos'));
  if (mills.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('millSame'));
  const from = V.mill, copy = v.copy === 'on';
  const keep = copy ? { milling_cost_per_kg: from.milling_cost_per_kg, byproduct_per_kg: from.byproduct_per_kg, hpp_per_kg: from.hpp_per_kg, het_per_kg: from.het_per_kg, need_photo: !!from.need_photo, approve_over_rp: from.approve_over_rp ?? null } : {};
  const m = await records.add('mills', { org_id: org(), name, capacity_t_day: cap, ...keep });
  if (copy) {
    const machines = data.machines.filter((x: Machine) => !x.deleted_at);
    if (machines.length) await records.add('machines', machines.map((x) => ({ mill_id: m.id, name: x.name, service_every_days: x.service_every_days })));
  }
  closeSheet();
  toast(t('millAdded')(name));
  await refresh({ force: true });
  setMill(m.id);
  goTo('home');
  return 'done';
}
/** What was counted in the warehouse. The difference with the records is what is saved, so the stock becomes what was counted. */
export async function countStock(v: Values) {
  const counted = num(v.kg), known = getApp().V.snap.stock[v.item as Item];
  if (counted == null || !(counted >= 0)) throw refuse(t('badValue'));
  const kg = Math.round((counted - known) * 10) / 10;
  if (!kg) { toast(t('stockSame')); return 'queued'; }
  queue(org(), 'stock_adjustments', { mill_id: mill(), item: v.item, kg, note: v.note || null });
  return savedHere(t('stockSaved'));
}
export async function addMember(v: Values) {
  await records.add('memberships', { org_id: org(), email: v.email.trim().toLowerCase(), role: v.role, mill_id: v.role === 'owner' ? null : v.mill_id || null });
}

// ------------------------------------------------------------ expenses, advances (kasbon) and orders

/** Until the server answers: an amount above the limit, from someone other than the owner, waits for the owner. */
function waitsFor(amount: number) {
  const { V } = getApp();
  return V.limit && !V.owner && amount > V.limit ? { approved_at: null } : {};
}
export async function addExpense(v: Values) {
  const amount = num(v.amount_rp)!;
  if (!(amount > 0)) throw refuse(t('mustPos'));
  if (v.spent_on > today()) throw refuse(t('noFuture'));
  queue(org(), 'expenses', { mill_id: mill(), kind: v.kind, amount_rp: Math.round(amount), spent_on: v.spent_on, how: v.how, note: v.note.trim() || null }, waitsFor(amount));
  return savedHere();
}
export async function giveAdvance(v: Values) {
  const { V, data } = getApp();
  const amount = num(v.amount_rp)!;
  if (!(amount > 0)) throw refuse(t('mustPos'));
  if (v.given_on > today()) throw refuse(t('noFuture'));
  const name = v.farmer.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const found = data.farmers.find((x) => x.name.toLowerCase() === name.toLowerCase());
  const farmer = found ? found.id : queue(org(), 'farmers', { mill_id: mill(), name });
  queue(org(), 'advances', { mill_id: mill(), farmer_id: farmer, kind: 'give', amount_rp: Math.round(amount), given_on: v.given_on, how: v.how, note: v.note.trim() || null }, waitsFor(amount));
  return savedHere(V.limit && !V.owner && amount > V.limit ? t('okSent') : undefined);
}
export async function repayAdvance(farmerId: Id, v: Values) {
  const left = getApp().V.advLeft.get(farmerId)?.left || 0, amount = Math.round(num(v.amount_rp)!);
  if (!(amount > 0) || amount > left) throw refuse(t('repayBad'));
  queue(org(), 'advances', { mill_id: mill(), farmer_id: farmerId, kind: 'repay', amount_rp: amount, given_on: today(), how: v.how });
  return savedHere();
}
export async function addOrder(v: Values) {
  if (!(num(v.kg)! > 0)) throw refuse(t('mustPos'));
  const name = v.buyer.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const found = getApp().data.buyers.find((b) => b.name.toLowerCase() === name.toLowerCase());
  const buyer = found ? found.id : queue(org(), 'buyers', { mill_id: mill(), name });
  queue(org(), 'orders', { mill_id: mill(), buyer_id: buyer, item: v.item, kg: num(v.kg), price_per_kg: v.price_per_kg ? Math.round(num(v.price_per_kg)!) : null, due_on: v.due_on || null, note: v.note.trim() || null });
  return savedHere();
}

// ------------------------------------------------------------ oversight, permits and tax

/** The owner's approval limit of this mill; empty turns it off. */
export async function saveLimit(v: Values) {
  const limit = v.limit === '' ? null : Math.round(Number(v.limit));
  if (limit != null && !(limit > 0)) throw refuse(t('mustPos'));
  await records.change('mills', mill(), { approve_over_rp: limit });
}
export async function countCash(v: Values) {
  const amount = Math.round(Number(v.counted_rp));
  if (!(amount >= 0) || v.counted_rp === '') throw refuse(t('badValue'));
  queue(org(), 'cash_counts', { mill_id: mill(), counted_rp: amount, note: v.note.trim() || null }, { created_by: getApp().S.user?.id || null });
  return savedHere();
}
export async function saveTax(v: Values) {
  const whole = (x: string) => { const k = Math.round(num(x)!); if (!(k >= 0)) throw refuse(t('badValue')); return k; };
  const reg = v.registered_on || null;
  if (reg && !(reg >= '1950-01-01' && reg <= today())) throw refuse(t('badValue'));
  await records.change('tax_settings', org(), {
    entity: v.entity, regime: v.regime, registered_on: reg, prior_year: Number(today().slice(0, 4)), prior_turnover_rp: whole(v.prior_turnover_rp),
    pph25_monthly: whole(v.pph25_monthly), pph21_monthly: whole(v.pph21_monthly), pph23_monthly: whole(v.pph23_monthly),
  });
}
/** A new permit, or a renewed one: then the old one (`renew`) is hidden. */
export async function savePermit(v: Values, renew: Id | null): Promise<'done'> {
  const name = v.name.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const from = v.issued_on || null, until = v.expires_on || null;
  if (from && until && until < from) throw refuse(t('permitDates'));
  queue(org(), 'permits', { org_id: org(), mill_id: v.mill_id || null, kind: v.kind, name, number: v.number.trim() || null, issued_on: from, expires_on: until, note: v.note.trim() || null });
  closeSheet();
  await sendOutbox();
  const problem = renew ? await records.change('permits', renew, { deleted_at: nowIso() }).then(() => null, (e) => e) : null;
  toast(problem ? errMsg(problem) : renew ? t('permitRenewed') : t('permitSaved'));
  await refresh({ force: true });
  return 'done';
}
