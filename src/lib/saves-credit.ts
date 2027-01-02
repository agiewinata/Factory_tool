// Saving what buyers may owe and were asked for, bills from before the app, and old records from an Excel file.
import { refuse } from './actions';
import type { Checked } from './import';
import { queue } from './outbox';
import * as records from './records';
import { refresh } from './refresh';
import { change, mill, org, savedHere, t, today } from './saves';
import { getApp } from './store';
import { uuid } from './sync';
import type { Values } from '@/components/ui/Form';
import type { How, Id } from './types';

const text = (v: string | undefined) => v?.trim() || null;
const whole = (v: string | undefined) => (text(v) ? Math.round(Number(v)) : null);

export async function saveBuyer(id: Id, v: Values) {
  const name = text(v.name);
  if (!name) throw refuse(t('nameNeeded'));
  if (getApp().data.buyers.some((b) => b.id !== id && !b.deleted_at && b.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('dupErr'));
  await records.change('buyers', id, { name, phone: text(v.phone) });
}
/** How much a buyer may owe and how long: only the owner. */
export const saveCredit = (id: Id, v: Values) => records.change('buyers', id, { limit_rp: whole(v.limit_rp), pay_days: whole(v.pay_days) }).then(() => {});
/** The reminder itself goes through WhatsApp; here only that it went. */
export const markReminded = (id: Id) => change('buyers', id, { reminded_at: new Date().toISOString() }, t('markReminded'), false);

export async function addOldBill(v: Values) {
  const amount_rp = whole(v.amount_rp), since_on = v.since_on || today();
  if (!amount_rp || amount_rp <= 0) throw refuse(t('mustPos'));
  if (since_on > today()) throw refuse(t('noFuture'));
  const name = text(v.buyer);
  if (!name) throw refuse(t('nameNeeded'));
  const buyer = getApp().data.buyers.find((b) => b.name.toLowerCase() === name.toLowerCase())?.id ?? queue(org(), 'buyers', { mill_id: mill(), name });
  queue(org(), 'debts', { mill_id: mill(), buyer_id: buyer, amount_rp, since_on, note: text(v.note) }, { farmer_id: null, paid: false });
  return savedHere();
}
export const payOldBill = (id: Id, how: How) => change('debts', id, { paid: true, paid_how: how }, t('paidOk'), false);

/** All rows of an Excel file in one step: all are saved, or none. */
export async function saveImport(name: string, { rows }: Checked) {
  await records.add('imports', { id: uuid(), mill_id: mill(), name: name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(-120) || 'Excel', ...rows });
  await refresh({ force: true });
}
export async function undoImport(id: Id) {
  if (confirm(t('impUndoQ'))) await change('imports', id, { deleted_at: new Date().toISOString() }, t('impUndone'));
}
