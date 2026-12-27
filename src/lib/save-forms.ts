// What the forms save. New records go through the outbox on this phone (queue), so they also work with no signal; settings need signal.
// Each throws when something typed is not right, and the form then shows why.
import { closeSheet, errMsg, openForm, refuse, toast } from './actions';
import * as M from './model';
import { goTo } from './nav';
import { queue } from './outbox';
import * as records from './records';
import { refresh, sendOutbox, showPending } from './refresh';
import { getApp, getBase, set } from './store';
import type { Values } from '@/components/ui/Form';
import type { Id, Machine } from './types';

const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);
const num = (x: string | null | undefined) => (x === '' || x == null ? null : Number(x));
const text = (x: string | undefined) => (x || '').trim() || null;
export const today = () => M.dayKey(Date.now());
/** The company that is open. */
const org = () => getApp().S.orgId!;

/** After queue(): the record is safe on this phone, so the form closes at once. Sending goes on by itself. */
function savedHere(message?: string): 'done' {
  closeSheet();
  toast(message || t('setSaved'));
  showPending();
  sendOutbox();
  return 'done';
}
function amountOf(v: Values): number {
  const amount = Math.round(num(v.amount_rp) ?? 0);
  if (!(amount > 0)) throw refuse(t('mustPos'));
  return amount;
}
/** Until the server answers: an amount above the limit, from someone other than the owner, waits for the owner. */
const waits = (amount: number) => { const { V } = getApp(); return !!V.limit && !V.owner && amount > V.limit; };
const waitsFor = (amount: number) => (waits(amount) ? { approved_at: null } : {});
/** The farmer or buyer that was picked (NameField); a new person is written down first. */
function person(table: 'farmers' | 'buyers', known: string, fresh: string): Id {
  if (!known && !fresh.trim()) throw refuse(t('pickName'));
  return known || queue(org(), table, { org_id: org(), name: fresh.trim() });
}

// ------------------------------------------------------------ expenses, advances (kasbon), orders, cash and stock

/** `wrong`: the expense that was typed wrongly. It is deleted first, which needs signal, and this one takes its place. */
export async function addExpense(v: Values, wrong?: Id) {
  const amount = amountOf(v);
  if (v.spent_on > today()) throw refuse(t('noFuture'));
  if (wrong) await records.change('expenses', wrong, { deleted_at: new Date().toISOString() });
  queue(org(), 'expenses', { mill_id: v.mill_id, kind: v.kind, amount_rp: amount, spent_on: v.spent_on, how: v.how, note: text(v.note), ...(wrong ? { replaces: wrong } : {}) }, waitsFor(amount));
  return savedHere(waits(amount) ? t('okSent') : wrong && t('fixed'));
}
export async function giveAdvance(v: Values) {
  const amount = amountOf(v);
  if (v.given_on > today()) throw refuse(t('noFuture'));
  queue(org(), 'advances', { org_id: org(), farmer_id: person('farmers', v.farmer_id, v.farmer_new), mill_id: v.mill_id || null, kind: 'give', amount_rp: amount, given_on: v.given_on, how: v.how, note: text(v.note) }, waitsFor(amount));
  return savedHere(waits(amount) ? t('okSent') : undefined);
}
export async function repayAdvance(farmerId: Id, v: Values) {
  const amount = amountOf(v), left = getApp().V.advLeft.get(farmerId)?.left || 0;
  if (amount > left) throw refuse(t('repayBad'));
  queue(org(), 'advances', { org_id: org(), farmer_id: farmerId, mill_id: v.mill_id || null, kind: 'repay', amount_rp: amount, given_on: today(), how: v.how });
  return savedHere(t('repaid'));
}
export async function addOrder(v: Values) {
  if (!(num(v.kg)! > 0)) throw refuse(t('mustPos'));
  queue(org(), 'orders', { mill_id: v.mill_id, buyer_id: person('buyers', v.buyer_id, v.buyer_new), item: v.item, kg: num(v.kg), price_per_kg: num(v.price_per_kg) || null, due_on: v.due_on || null, note: text(v.note) });
  return savedHere();
}
export async function countCash(v: Values) {
  if (v.counted_rp === '') throw refuse(t('badValue'));
  queue(org(), 'cash_counts', { mill_id: v.mill_id, counted_rp: Math.round(Number(v.counted_rp)), note: text(v.note) }, { created_by: getApp().S.user?.id || null });
  return savedHere(t('cashSavedS'));
}
/** What was counted in the warehouse; the difference with the records is what is saved. */
export async function countStock(v: Values) {
  const known = getApp().V.snapOf(v.mill_id)?.stock[v.item as keyof M.StockByItem] ?? 0;
  const kg = Math.round((Number(v.kg) - known) * 100) / 100;
  if (v.kg === '' || Number(v.kg) < 0) throw refuse(t('badValue'));
  if (!kg) { closeSheet(); toast(t('stockSame')); return 'done'; }
  queue(org(), 'stock_adjustments', { mill_id: v.mill_id, item: v.item, kg, note: text(v.note) });
  return savedHere(t('stockSaved'));
}

/** A new permit, or a renewed one: then the old one (`renew`) is hidden. */
export async function savePermit(v: Values, renew: Id | null): Promise<'done'> {
  const name = v.name.trim(), from = v.issued_on || null, until = v.expires_on || null;
  if (!name) throw refuse(t('nameNeeded'));
  if (renew && !until) throw refuse(t('permitNeedsEnd'));
  if (from && until && until < from) throw refuse(t('permitDates'));
  queue(org(), 'permits', { org_id: org(), mill_id: v.mill_id || null, kind: v.kind, name, number: text(v.number), issued_on: from, expires_on: until, note: text(v.note) });
  closeSheet();
  await sendOutbox();
  const problem = renew ? await records.change('permits', renew, { deleted_at: new Date().toISOString() }).then(() => null, (e) => e) : null;
  toast(problem ? errMsg(problem) : renew ? t('permitRenewed') : t('permitSaved'));
  await refresh({ force: true });
  return 'done';
}

/** The owner does not want a purchase to be paid, and says why. The clerk and the manager read it. */
export async function refusePay(id: Id, v: Values): Promise<'done'> {
  const why = v.why.trim();
  if (!why) throw refuse(t('needed'));
  await records.change('paddy_purchases', id, { pay_no_why: why });
  closeSheet();
  toast(t('okNoPayDone'));
  await refresh({ force: true });
  return 'done';
}

// ------------------------------------------------------------ people

/** The phone number (and village) of a farmer or buyer. */
export const savePerson = (table: 'farmers' | 'buyers', id: Id, v: Values) =>
  records.change(table, id, { phone: text(v.phone), ...(table === 'farmers' ? { village: text(v.village) } : {}) });
/** Someone new in the team. Their page opens, with the invitation to send. */
export async function addMember(v: Values): Promise<'done'> {
  const m = await records.add('memberships', { org_id: org(), email: v.email.trim().toLowerCase(), name: text(v.name), role: v.role, mill_id: v.role === 'owner' ? null : v.mill_id || null });
  await refresh({ force: true });
  openForm('member', m.id);
  return 'done';
}
export const saveMember = (id: Id, v: Values) => records.change('memberships', id, { name: text(v.name) });

// ------------------------------------------------------------ the company and its mills

/** Changes something of the company itself, on the server and here. */
async function changeCompany(values: { name?: string; approve_over_rp?: number | null }) {
  await records.change('organizations', org(), values);
  set({ orgs: getApp().S.orgs.map((o) => (o.id === org() ? { ...o, ...values } : o)) });
}
export async function renameCompany(v: Values) {
  const name = v.name.trim();
  if (!name) throw refuse(t('nameNeeded'));
  await changeCompany({ name });
}
/** The owner's approval limit; empty turns it off. */
export async function saveLimit(v: Values) {
  const limit = num(v.limit);
  if (limit != null && !(limit > 0)) throw refuse(t('mustPos'));
  await changeCompany({ approve_over_rp: limit });
}
export async function saveMill(id: Id, v: Values) {
  const whole = (x: string) => Math.round(num(x)!);
  await records.change('mills', id, {
    name: v.name.trim(), capacity_t_day: num(v.capacity_t_day), milling_cost_per_kg: whole(v.milling_cost_per_kg), byproduct_per_kg: whole(v.byproduct_per_kg),
    hpp_per_kg: whole(v.hpp_per_kg), het_per_kg: whole(v.het_per_kg), lat: num(v.lat), lon: num(v.lon),
  });
  set({ calc: null });
}
/** The new mill can start with the first mill's settings and machines. */
export async function addMillLike(v: Values): Promise<'done'> {
  const { V, data } = getApp(), name = v.name.trim(), cap = num(v.capacity_t_day);
  if (!name) throw refuse(t('nameNeeded'));
  if (!(cap! > 0)) throw refuse(t('mustPos'));
  if (V.mills.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('millSame'));
  const from = V.mills[0], copy = v.copy === 'on' && from;
  const keep = copy ? { milling_cost_per_kg: from.milling_cost_per_kg, byproduct_per_kg: from.byproduct_per_kg, hpp_per_kg: from.hpp_per_kg, het_per_kg: from.het_per_kg, need_photo: !!from.need_photo } : {};
  const m = await records.add('mills', { org_id: org(), name, capacity_t_day: cap, ...keep });
  const machines = copy ? (data.machines || []).filter((x: Machine) => x.mill_id === from.id && !x.deleted_at) : [];
  if (machines.length) await records.add('machines', machines.map((x) => ({ mill_id: m.id, name: x.name, service_every_days: x.service_every_days })));
  closeSheet();
  toast(t('millAdded')(name));
  await refresh({ force: true });
  goTo('mill', `?id=${m.id}`);
  return 'done';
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
