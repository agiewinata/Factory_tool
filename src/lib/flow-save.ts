// Saving a record from the add-a-record sheet. A new one goes into the outbox on this phone, so it also works with no signal.
// One that takes the place of a wrong record needs signal: the server puts the wrong one away in the same step.
import { num, peopleFor, whoIs, type Flow } from './flow';
import { buySums, openOrdersFor, orderPicked, yieldOf } from './flow-check';
import { photoFile, queue } from './outbox';
import * as records from './records';
import { refresh, sendOutbox, showPending } from './refresh';
import { saved } from './storage';
import { uuid } from './sync';
import type { ReceiptKind, ReceiptRecord } from './files';
import type { MillSnapshot } from './model';
import type { App, FlowKind } from './store';
import type { Id, OutboxItem } from './types';

/** A saved record: the sentence for the "saved" screen, and its receipt when it has one. */
export interface SavedRecord { message: string; receipt?: { kind: ReceiptKind; r: ReceiptRecord } }
/** A record that is ready to be saved. `local`: what this phone already shows before the server has it. */
interface Draft extends SavedRecord { table: records.Table; row: Record<string, unknown> & { id: Id }; local?: Record<string, unknown>; photo?: OutboxItem['photo'] }

/** Saves the record. Throws when the server refuses it. */
export async function saveFlow(app: App, flow: Flow, s: MillSnapshot): Promise<SavedRecord> {
  const { table, row, local, photo, message, receipt } = DRAFTS[flow.kind](app, flow, s);
  if (flow.wrong) await replace(table, { ...row, replaces: flow.wrong.id }, photo);
  else {
    queue(app.S.orgId!, table, row, local, photo ? { photo } : {});
    showPending();
    sendOutbox();
  }
  return { message, receipt };
}
async function replace(table: records.Table, row: Draft['row'], photo: Draft['photo']) {
  await sendOutbox(); // the name of someone new goes first
  if (photo?.data) await records.sendPhoto(photo.path, photoFile(photo.data));
  await records.add(table, row);
  await refresh({ force: true });
}

/** Makes the farmer or buyer first when the name is new. Returns their id. */
function personId(app: App, flow: Flow): Id | null {
  if (flow.who) return flow.who;
  const { orgId: org, mill: mill_id } = app.S, name = flow.whoName.trim();
  if (!name) return null;
  const found = peopleFor(app, flow.kind).find((p) => p.name.toLowerCase() === name.toLowerCase());
  return found ? found.id : queue(org!, flow.kind === 'sell' ? 'buyers' : 'farmers', { mill_id, name, phone: flow.phone.trim() || null });
}
/** Only a record that is written down again can already be paid. */
const payment = ({ paid }: Flow) => (paid ? { paid: true, paid_how: paid } : {});
/** For the receipt: the time it was first written down. */
const since = (flow: Flow) => ({ paid: !!flow.paid, created_at: flow.wrong?.created_at ?? new Date().toISOString() });

const DRAFTS: Record<FlowKind, (app: App, flow: Flow, s: MillSnapshot) => Draft> = {
  truck(app, flow, s) {
    const plate = flow.plate.trim().toUpperCase();
    return { table: 'gate_visits', row: { id: uuid(), mill_id: s.id, plate, farmer_id: personId(app, flow) }, local: { arrived_at: new Date().toISOString() }, message: app.t('savedMsg').truck({ plate, mill: s.name }) };
  },
  buy(app, flow, s) {
    const { S, t, f } = app, { weight, deduction, price, total, take } = buySums(app, flow);
    const id = uuid(), photo = flow.photo ? { path: `${s.id}/${id}.jpg`, data: flow.photo } : undefined;
    const row = {
      id, mill_id: s.id, farmer_id: personId(app, flow)!, gate_visit_id: flow.gate, gross_kg: weight, moisture_pct: num(flow.moisture), deduction_kg: deduction,
      price_per_kg: Math.round(price), advance_rp: take, reading_id: flow.reading, tare_id: flow.tare, ...(photo ? { photo: photo.path } : {}), ...payment(flow),
    };
    // The weighed truck leaves the queue now; the server hears about it once the purchase is sent.
    if (flow.gate && !flow.wrong) saved.set('giling:gatedone', [...saved.get<Id[]>('giling:gatedone', []), flow.gate]);
    return {
      table: 'paddy_purchases', row, local: { net_kg: weight - deduction, total_rp: total, created_by: S.user?.id || null }, photo,
      message: t('savedMsg').buy({ kg: weight - deduction, who: whoIs(app, flow), mill: s.name }, f), receipt: { kind: 'buy', r: { ...row, ...since(flow) } },
    };
  },
  mill(app, flow, s) {
    const { paddy, rice, pct } = yieldOf(flow, null), { broken, bran, husk, head } = flow.extra;
    return {
      table: 'milling_runs',
      row: { id: uuid(), mill_id: s.id, farmer_id: personId(app, flow), paddy_kg: paddy, rice_kg: rice, broken_kg: num(broken), bran_kg: num(bran), husk_kg: num(husk), head_rice_pct: head === '' ? null : num(head) },
      message: app.t('savedMsg').mill({ kg: rice, y: pct, mill: s.name }, app.f),
    };
  },
  sell(app, flow, s) {
    const open = openOrdersFor(app, flow), order = orderPicked(flow, open);
    const row = {
      id: uuid(), mill_id: s.id, buyer_id: personId(app, flow)!, item: flow.item, kg: num(flow.kg), price_per_kg: Math.round(num(flow.price)),
      order_id: open.some((o) => o.id === order) ? order || null : null, sheet_id: (flow.item === 'rice' && flow.sheet) || null, ...payment(flow),
    };
    return {
      table: 'sales', row, message: app.t('savedMsg').sell({ kg: row.kg, who: whoIs(app, flow), mill: s.name }, app.f),
      receipt: { kind: 'sell', r: { ...row, ...since(flow) } },
    };
  },
};
