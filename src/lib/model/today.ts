// Today at the mills: trucks waiting at the gate, and everything that happened.
import type { GateVisit, Id, Item, Mill, OrgData } from '../types';
import { DAY, live, n } from './basics.ts';
import { onDay } from './daily.ts';
import { dayKey } from './time.ts';

export type GateRow = GateVisit & { waitMin: number };
export interface TimelineEvent {
  id: Id; table: 'gate_visits' | 'paddy_purchases' | 'milling_runs' | 'sales' | 'toll_lots' | 'toll_runs' | 'toll_outs'; millId: Id; at: string;
  kind: 'truck' | 'buy' | 'mill' | 'sell' | 'tollIn' | 'tollMill' | 'tollOut'; mill: string; pending: boolean;
  plate?: string; who?: string; kg?: number; yield?: number; item?: Item;
}

/** Trucks that came in and have not been weighed yet. */
export function gateQueue(data: OrgData, millIds: Id[], now = Date.now()): GateRow[] {
  const since = now - 2 * DAY;
  return live(data.gate)
    .filter((v) => millIds.includes(v.mill_id) && !v.done_at && (new Date(v.arrived_at) as any) > since)
    .map((v) => ({ ...v, waitMin: Math.max(0, Math.floor((now - (new Date(v.arrived_at) as any)) / 60000)) }))
    .sort((a, b) => b.waitMin - a.waitMin);
}

/** Today's events across mills, newest last. */
export function timeline(data: OrgData, mills: Mill[], now = Date.now()): TimelineEvent[] {
  const day = dayKey(now), ids = mills.map((m) => m.id), name = new Map(mills.map((m) => [m.id, m.name]));
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const ev: TimelineEvent[] = [];
  for (const v of onDay(live(data.gate), day)) if (ids.includes(v.mill_id)) ev.push({ id: v.id, table: 'gate_visits', millId: v.mill_id, at: v.arrived_at || v.created_at, kind: 'truck', mill: name.get(v.mill_id)!, plate: v.plate, who: farmers.get(v.farmer_id!) || '', pending: !!v._pending });
  for (const r of onDay(live(data.buys), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'paddy_purchases', millId: r.mill_id, at: r.created_at, kind: 'buy', mill: name.get(r.mill_id)!, kg: n(r.net_kg), who: farmers.get(r.farmer_id) || '', pending: !!r._pending });
  for (const r of onDay(live(data.runs), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'milling_runs', millId: r.mill_id, at: r.created_at, kind: 'mill', mill: name.get(r.mill_id)!, kg: n(r.rice_kg), yield: (n(r.rice_kg) / n(r.paddy_kg)) * 100, pending: !!r._pending });
  for (const r of onDay(live(data.sales), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'sales', millId: r.mill_id, at: r.created_at, kind: 'sell', mill: name.get(r.mill_id)!, kg: n(r.kg), item: r.item || 'rice', who: buyers.get(r.buyer_id) || '', pending: !!r._pending });
  const owners = new Map((data.tollOwners ?? []).map((o) => [o.id, o.name])), lots = new Map((data.tollLots ?? []).map((l) => [l.id, owners.get(l.owner_id) ?? '']));
  const toll = <T extends { id: Id; mill_id: Id; created_at: string; deleted_at?: string | null; _pending?: boolean }>(rows: T[] | undefined, table: TimelineEvent['table'], kind: TimelineEvent['kind'], more: (r: T) => Partial<TimelineEvent>) => {
    for (const r of onDay(live(rows), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table, kind, millId: r.mill_id, at: r.created_at, mill: name.get(r.mill_id)!, pending: !!r._pending, ...more(r) });
  };
  toll(data.tollLots, 'toll_lots', 'tollIn', (r) => ({ kg: n(r.paddy_kg), who: owners.get(r.owner_id) }));
  toll(data.tollRuns, 'toll_runs', 'tollMill', (r) => ({ kg: n(r.rice_kg), who: lots.get(r.lot_id) }));
  toll(data.tollOuts, 'toll_outs', 'tollOut', (r) => ({ kg: n(r.kg), item: r.item, who: r.taken_by }));
  return ev.sort((a, b) => (a.at < b.at ? -1 : 1));
}
