// Saving the work on paddy and rice: jasa giling, the dryer, quality sheets and the harvest calendar. Selling on credit is in saves-credit.ts.
import { errMsg, refuse, toast } from './actions';
import * as M from './model';
import { queue } from './outbox';
import * as records from './records';

import { change, mill, org, savedHere, t } from './saves';
import { getApp } from './store';
import { uuid } from './sync';
import type { Values } from '@/components/ui/Form';
import type { Weighing } from '@/components/shared/ScalePick';
import type { Id, Item, TollTerms } from './types';

const text = (v: string | undefined) => v?.trim() || null;
/** A typed number, also with a comma; null when the box is empty. */
const amount = (v: string | undefined) => (text(v) ? Number(v!.replace(',', '.')) : null);
function must(v: string | undefined, most = Infinity, tooMuch: string = t('tooBig')): number {
  const n = amount(v);
  if (n == null || !(n > 0)) throw refuse(t('mustPos'));
  if (n > most + 0.05) throw refuse(tooMuch);
  return n;
}
/** Somebody with this name: one we know, or a new one. */
function someone(table: 'toll_owners' | 'farmers', known: { id: Id; name: string; deleted_at?: string | null }[], typed: string | undefined, more: Record<string, unknown> = {}): Id {
  const name = text(typed);
  if (!name) throw refuse(t('nameNeeded'));
  return known.find((x) => !x.deleted_at && x.name.trim().toLowerCase() === name.toLowerCase())?.id ?? queue(org(), table, { mill_id: mill(), name, ...more });
}
const me = () => ({ created_by: getApp().S.user?.id ?? null });

// ------------------------------------------------------------ jasa giling

export async function takeLot(v: Values, weight: Weighing | null) {
  const paddy_kg = weight?.kg ?? must(v.paddy_kg, 200000), owner_id = someone('toll_owners', getApp().data.tollOwners, v.owner, { kind: v.kind || 'farmer' });
  const sacks = amount(v.sacks);
  queue(org(), 'toll_lots', { mill_id: mill(), owner_id, paddy_kg, moisture_pct: amount(v.moisture_pct), sacks: sacks && Math.round(sacks), doc_no: text(v.doc_no), note: text(v.note), reading_id: weight?.reading ?? null, tare_id: weight?.tare ?? null }, me());
  return savedHere();
}
/** What was agreed with an owner, for the next lots and for these, which had nothing agreed yet. Needs signal. */
export async function setTerms(owner_id: Id, v: Values, lots: Id[] = []) {
  const how = v.fee_how as TollTerms['fee_how'], share = how === 'share', fee = amount(share ? v.fee_pct : v.fee_rp);
  if (fee == null || !(fee >= 0) || (share && !fee)) throw refuse(t('badValue'));
  const terms = await records.add('toll_terms', { id: uuid(), mill_id: mill(), owner_id, fee_how: how, fee_rp: share ? null : Math.round(fee), fee_pct: share ? fee : null, rice_pct: amount(v.rice_pct), extras: v.extras });
  for (const lot of lots) await records.change('toll_lots', lot, { terms_id: terms.id });
}
export async function millLot(lot: M.LotRow, v: Values) {
  const paddy_kg = must(v.paddy_kg, lot.left.paddy, t('tollTooMuch')), rice_kg = must(v.rice_kg, paddy_kg, t('riceMore'));
  const [broken_kg, bran_kg, husk_kg] = [v.broken_kg, v.bran_kg, v.husk_kg].map((x) => amount(x) ?? 0);
  if (rice_kg + broken_kg + bran_kg + husk_kg > paddy_kg) throw refuse(t('riceMore'));
  queue(org(), 'toll_runs', { mill_id: mill(), lot_id: lot.id, paddy_kg, rice_kg, broken_kg, bran_kg, husk_kg }, me());
  return savedHere();
}
export async function handOver(lot: M.LotRow, v: Values) {
  const item = v.item as Item, taken_by = text(v.taken_by);
  const kg = must(v.kg, lot.left[item], t('tollTooMuch'));
  if (!taken_by) throw refuse(t('takenNeeded'));
  queue(org(), 'toll_outs', { mill_id: mill(), lot_id: lot.id, item, kg, taken_by }, me());
  return savedHere();
}
export async function payFee(lot: M.LotRow, v: Values) {
  queue(org(), 'toll_fees', { mill_id: mill(), lot_id: lot.id, amount_rp: Math.round(must(v.amount_rp, lot.feeLeft, t('tollPaidMuch'))), how: v.how }, me());
  return savedHere();
}
export async function closeLot(id: Id) {
  if (confirm(t('lotCloseQ'))) await change('toll_lots', id, { closed_at: new Date().toISOString() }, t('lotClosed'));
}
export async function saveOwner(id: Id, v: Values) {
  const name = text(v.name);
  if (!name) throw refuse(t('nameNeeded'));
  if (getApp().data.tollOwners.some((o) => o.id !== id && !o.deleted_at && o.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('ownerSame'));
  await records.change('toll_owners', id, { name, phone: text(v.phone), kind: v.kind });
}

// ------------------------------------------------------------ the quality of a batch

export async function saveSheet(batch: M.Batch, v: Values, photo = '') {
  const measures = Object.fromEntries(M.MEASURES.map((k) => [k, amount(v[k])]));
  if (['water_pct', 'broken_pct', 'menir_pct'].some((k) => measures[k] == null)) throw refuse(t('badValue'));
  const grains = measures.paddy_grains;
  queue(org(), 'quality_sheets', { mill_id: mill(), run_id: batch.toll ? null : batch.id, toll_run_id: batch.toll ? batch.id : null, ...measures, paddy_grains: grains == null ? null : Math.round(grains), note: text(v.note) }, { code: null, ...me() },
    photo ? { file: { id: uuid(), name: t('qPhoto'), data: photo } } : {});
  return savedHere();
}

// ------------------------------------------------------------ the dryer

export async function startLoad(v: Values) {
  const lot = getApp().V.lots.find((l) => l.id === v.lot_id), wet_kg = must(v.wet_kg, lot?.left.paddy, t('tollTooMuch'));
  queue(org(), 'drying_loads', { mill_id: mill(), lot_id: lot?.id ?? null, how: v.how, device_id: v.device_id || null, wet_kg, wet_pct: must(v.wet_pct, 45), note: text(v.note) }, { done_at: null, dry_kg: null, dry_pct: null, fuel: null, fuel_amount: null, ...me() });
  return savedHere(t('drySaved'));
}
export async function finishLoad(load: M.DryRow, v: Values) {
  const dry_kg = must(v.dry_kg, Number(load.wet_kg), t('dryOver')), dry_pct = must(v.dry_pct, Number(load.wet_pct), t('dryOver')), fuel = text(v.fuel);
  await records.change('drying_loads', load.id, { dry_kg, dry_pct, fuel, fuel_amount: fuel ? amount(v.fuel_amount) : null, done_at: new Date().toISOString() });
}

// ------------------------------------------------------------ the harvest calendar

export async function addPlanting(v: Values) {
  const { planted_on, harvest_on } = v, days = M.daysBetween(planted_on, harvest_on);
  if (!(days >= 30 && days <= 365)) throw refuse(t('badValue'));
  const row = { mill_id: mill(), area_ha: must(v.area_ha, 1000), variety: text(v.variety), planted_on, harvest_on, expected_kg: must(v.expected_kg, 20000000) };
  queue(org(), 'plantings', { ...row, farmer_id: someone('farmers', getApp().data.farmers, v.farmer) }, { called_at: null, closed_at: null, ...me() });
  return savedHere();
}
export const moveHarvest = (id: Id, v: Values) => records.change('plantings', id, { harvest_on: v.harvest_on, expected_kg: must(v.expected_kg, 20000000) }).then(() => {});
export const markCalled = (id: Id) => change('plantings', id, { called_at: new Date().toISOString() }, t('hvCalledOk'));
export const markHarvested = (id: Id) => change('plantings', id, { closed_at: new Date().toISOString() }, t('hvOverOk'));

// ------------------------------------------------------------ scales and sensors

export async function addDevice(v: Values) {
  const name = text(v.name);
  if (!name) throw refuse(t('nameNeeded'));
  await records.add('devices', { id: uuid(), mill_id: mill(), kind: v.kind, name });
}
/** The key of a device, only this once. Null: it was not made. */
export async function makeKey(id: Id): Promise<string | null> {
  try { return (await records.newDeviceKey(id)).key; } catch (e) { toast(errMsg(e)); return null; }
}
export async function takeOffDevice(id: Id) {
  if (confirm(t('devOffQ'))) await change('devices', id, { deleted_at: new Date().toISOString() }, t('devOff'));
}
