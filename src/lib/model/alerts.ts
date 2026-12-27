// The list of things that need a look: losses, services, trucks, orders, permits and tax.
import type { PageName } from '../pages';
import type { Id, OrgData } from '../types';
import type { MillSnapshot } from './mill.ts';
import type { TaxMonth } from './tax.ts';
import { orderRows } from './orders.ts';
import { permitRows } from './permits.ts';
import { gateQueue } from './today.ts';

export interface Alert {
  id: string; mill: Id | null; millName?: string; level: 'bad' | 'warn'; kind: string; /** The page to look at. */ go?: PageName;
  [detail: string]: any;
}

/** Things that need a look, worst first. Each: { mill, level: 'bad' | 'warn', kind, ... }. */
export function alerts(data: OrgData, snaps: MillSnapshot[], tax: TaxMonth | null | undefined, now = Date.now()): Alert[] {
  const out: Alert[] = [];
  for (const s of snaps) {
    if (s.margin != null && s.margin < -60 && (s.running || s.paddyInKg > 0)) out.push({ id: `loss:${s.id}`, mill: s.id, millName: s.name, level: 'bad', kind: 'loss', perKg: -s.margin, paddy: s.terms.paddy, breakEven: s.breakEven });
    for (const m of s.machines) {
      if (m.state === 'due') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'bad', kind: 'service', machine: m.name, since: m.since, every: m.every });
      else if (m.state === 'soon') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'warn', kind: 'serviceSoon', machine: m.name, since: m.since, every: m.every });
    }
    if (s.stock.paddy < -0.05 || s.stock.rice < -0.05) out.push({ id: `stock:${s.id}`, mill: s.id, millName: s.name, level: 'warn', kind: 'negStock' });
  }
  for (const v of gateQueue(data, snaps.map((s) => s.id), now)) {
    if (v.waitMin >= 60) out.push({ id: `gate:${v.id}`, mill: v.mill_id, millName: snaps.find((s) => s.id === v.mill_id)?.name, level: 'warn', kind: 'truckWait', plate: v.plate, minutes: v.waitMin });
  }
  for (const o of orderRows(data, snaps.map((s) => s.id), now)) {
    if (o.done || o.daysLeft == null || o.daysLeft > 2) continue;
    out.push({ id: `order:${o.id}`, mill: o.mill_id, millName: snaps.find((s) => s.id === o.mill_id)?.name, level: o.daysLeft < 0 ? 'bad' : 'warn', kind: 'orderDue', buyerId: o.buyer_id, item: o.item, leftKg: o.leftKg, days: o.daysLeft });
  }
  for (const p of permitRows(data, snaps.map((s) => s.id), now)) {
    if (p.state !== 'gone' && p.state !== 'soon') continue;
    if (p.state === 'soon' && p.daysLeft! > 30) continue;
    out.push({ id: `permit:${p.id}`, mill: p.mill_id, millName: snaps.find((s) => s.id === p.mill_id)?.name, level: p.daysLeft! <= 7 ? 'bad' : 'warn', kind: 'permit', name: p.name, days: p.daysLeft, go: 'permits' });
  }
  if (tax?.yearly && tax.yearly.daysLeft >= 0 && tax.yearly.daysLeft <= 14) out.push({ id: `yearly:${tax.yearly.due}`, mill: null, level: tax.yearly.daysLeft <= 3 ? 'bad' : 'warn', kind: 'yearly', days: tax.yearly.daysLeft, due: tax.yearly.due, go: 'tax' });
  if (tax && tax.total > 0 && tax.daysLeft <= 5) out.push({ id: `tax:${tax.payBy}`, mill: null, level: tax.daysLeft <= 1 ? 'bad' : 'warn', kind: 'tax', days: tax.daysLeft, total: tax.total });
  const rank = { bad: 0, warn: 1 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
