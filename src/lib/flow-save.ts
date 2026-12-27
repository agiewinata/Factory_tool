// Saving a record from the add-a-record sheet: into the outbox on this phone, which sends it as soon as there is signal.
import { peopleFor, num, whoIs, type Flow } from './flow';
import { sameName } from './model';
import { buySums, checkLast, mayPayNow, openOrdersFor, orderPicked, yieldOf } from './flow-check';
import { queue } from './outbox';
import * as records from './records';
import { refresh } from './refresh';
import { saved } from './storage';
import { uuid } from './sync';
import type { ReceiptKind, ReceiptRecord } from './files';
import type { MillSnapshot } from './model';
import { getApp, type App, type FlowKind } from './store';
import type { Id } from './types';

/** A saved record: the sentence for the "saved" screen, and its receipt when it has one. */
export interface SavedRecord { message: string; kind: FlowKind; receipt?: { kind: ReceiptKind; r: ReceiptRecord }; truck?: Id }
export type Outcome = SavedRecord | { error: string };

/** Puts the record in the outbox on this phone, or says what is wrong with it. */
export function saveFlow(app: App, flow: Flow): Outcome {
  const s = app.V.snapOf(flow.mill);
  if (!s) return { error: app.t('noPermission') };
  const error = checkLast(app, flow, s);
  if (error) return { error };
  return { truck: saveTruck, buy: saveBuy, mill: saveMilling, sell: saveSale }[flow.kind](app, flow, s);
}
/** Before a wrong record is written down again, the old one is deleted. That needs signal; it throws when it is refused. */
export async function removeWrong({ table, id }: NonNullable<Flow['fix']>): Promise<App> {
  await records.change(table, id, { deleted_at: new Date().toISOString() });
  await refresh({ force: true });
  return getApp();
}
/** The right record keeps the time of the wrong one, and says which one it replaces. */
const instead = (flow: Flow) => (flow.fix ? { created_at: flow.fix.created_at, replaces: flow.fix.id } : {});
/** Paid straight away, or not yet. */
const paying = (app: App, flow: Flow) => (flow.paid && mayPayNow(app, flow) ? { paid: true, paid_how: flow.paid } : {});

/** Makes the farmer or buyer first when the name is new. Returns their id. */
function personId(app: App, flow: Flow): Id | null {
  if (flow.who) return flow.who;
  const org = app.S.orgId!, name = flow.whoName.trim();
  if (!name) return null;
  const found = sameName<{ id: Id; name: string }>(peopleFor(app, flow.kind), name);
  return found ? found.id : queue(org, flow.kind === 'sell' ? 'buyers' : 'farmers', { org_id: org, name, phone: flow.phone.trim() || null });
}

function saveTruck(app: App, flow: Flow, s: MillSnapshot): SavedRecord {
  const { S, t } = app, plate = flow.plate.trim().toUpperCase();
  const truck = queue(S.orgId!, 'gate_visits', { mill_id: s.id, plate, farmer_id: personId(app, flow), arrived_at: new Date().toISOString() });
  return { kind: 'truck', message: t('savedMsg').truck({ plate, mill: s.name }), truck };
}

function saveBuy(app: App, flow: Flow, s: MillSnapshot): SavedRecord {
  const { S, t, f } = app, { weight, deduction, price, total, take } = buySums(app, flow);
  const id = uuid(), photo = flow.photo ? { path: `${s.id}/${id}.jpg`, data: flow.photo } : null;
  const row = {
    id, mill_id: s.id, farmer_id: personId(app, flow)!, gate_visit_id: flow.gate, gross_kg: weight, moisture_pct: num(flow.moisture), deduction_kg: deduction,
    price_per_kg: Math.round(price), advance_rp: take, ...(photo ? { photo: photo.path } : {}), ...paying(app, flow), ...instead(flow),
  };
  queue(S.orgId!, 'paddy_purchases', row, { net_kg: weight - deduction, total_rp: total, created_by: S.user?.id || null, ...instead(flow) }, photo ? { photo } : {});
  // The weighed truck leaves the queue now; the server hears about it once the purchase is sent.
  if (flow.gate) saved.set('giling:gatedone', [...saved.get<Id[]>('giling:gatedone', []), flow.gate]);
  return {
    kind: 'buy', message: t('savedMsg').buy({ kg: weight - deduction, who: whoIs(app, flow), mill: s.name }, f),
    receipt: { kind: 'buy', r: { paid: false, created_at: new Date().toISOString(), ...row } },
  };
}

function saveMilling(app: App, flow: Flow, s: MillSnapshot): SavedRecord {
  const { S, t, f } = app, { paddy, rice, pct } = yieldOf(flow, null), { broken, bran, husk, head } = flow.extra;
  queue(S.orgId!, 'milling_runs', { mill_id: s.id, farmer_id: personId(app, flow), paddy_kg: paddy, rice_kg: rice, broken_kg: num(broken), bran_kg: num(bran), husk_kg: num(husk), head_rice_pct: head === '' ? null : num(head), ...instead(flow) }, instead(flow));
  return { kind: 'mill', message: t('savedMsg').mill({ kg: rice, y: pct, mill: s.name }, f) };
}

function saveSale(app: App, flow: Flow, s: MillSnapshot): SavedRecord {
  const { S, t, f } = app, open = openOrdersFor(app, flow), order = open.find((o) => o.id === orderPicked(flow, open));
  const row = {
    mill_id: s.id, buyer_id: personId(app, flow)!, item: flow.item, kg: num(flow.kg), price_per_kg: Math.round(num(flow.price)),
    order_id: order?.id ?? null, ...paying(app, flow), ...instead(flow),
  };
  const left = order && order.leftKg - row.kg, rest = left == null ? '' : left > 0.05 ? t('orderRest')(f.kilos(left)) : t('orderFull');
  const id = queue(S.orgId!, 'sales', row, instead(flow));
  return {
    kind: 'sell', message: [t('savedMsg').sell({ kg: row.kg, who: whoIs(app, flow), mill: s.name }, f), rest].filter(Boolean).join(' '),
    receipt: { kind: 'sell', r: { paid: false, created_at: new Date().toISOString(), ...row, id } },
  };
}
