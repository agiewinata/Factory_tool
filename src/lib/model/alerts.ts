// The list of things that need a look: losses, services, trucks, orders, permits and tax, and what people wrote themselves.
import type { PageName } from '../pages';
import type { Id, OrgData } from '../types';
import { buyerRows } from './buyers.ts';
import { dryRows } from './drying.ts';
import { plantingRows } from './harvest.ts';
import type { MillSnapshot } from './mill.ts';
import type { TaxMonth } from './tax.ts';
import { noticeRows, type NoticeRow } from './notices.ts';
import { orderRows } from './orders.ts';
import { permitRows } from './permits.ts';
import { gateQueue } from './today.ts';
import { lotRows } from './toll.ts';

export interface Alert {
  id: string; mill: Id | null; millName?: string; level: 'bad' | 'warn'; kind: string; /** The page to look at. */ go?: PageName;
  /** How bad it is, in steps. One that was marked as done comes back when it gets worse. */
  weight?: number;
  /** A warning or report that somebody wrote: marked as done for everyone. */
  notice?: Id;
  [detail: string]: any;
}

/** What was marked as done on this phone: how bad it was then, and until when it stays away (0: for good). */
export type Marks = Record<string, [weight: number, until: number]>;
export const REST = 7 * 864e5; // an alert that is still true comes back after a week
export function isMarked(marks: Marks, { id, weight = 0 }: Pick<Alert, 'id' | 'weight'>, now = Date.now()): boolean {
  const [was, until] = marks[id] ?? [-1, 0];
  return was >= weight && (!until || now < until);
}

/** Things that need a look, worst first. Each: { mill, level: 'bad' | 'warn', kind, ... }. */
export function alerts(data: OrgData, snaps: MillSnapshot[], tax: TaxMonth | null | undefined, now = Date.now()): Alert[] {
  const out: Alert[] = [], ids = snaps.map((s) => s.id), nameOf = (id: Id | null) => snaps.find((s) => s.id === id)?.name;
  for (const s of snaps) {
    const here = { mill: s.id, millName: s.name }, below = Math.max(-s.stock.paddy, -s.stock.rice);
    if (s.margin != null && s.margin < -60 && (s.running || s.paddyInKg > 0)) {
      out.push({ ...here, id: `loss:${s.id}`, weight: Math.floor(-s.margin / 100), level: 'bad', kind: 'loss', perKg: -s.margin, paddy: s.terms.paddy, breakEven: s.breakEven });
    }
    for (const m of s.machines) if (m.state !== 'ok') {
      const due = m.state === 'due';
      out.push({ ...here, id: `mach:${m.id}:${m.last}`, weight: due ? 1 + Math.floor((m.since - m.every) / 7) : 0, level: due ? 'bad' : 'warn', kind: due ? 'service' : 'serviceSoon', machine: m.name, since: m.since, every: m.every });
    }
    if (below > 0.05) out.push({ ...here, id: `stock:${s.id}`, weight: Math.floor(below / 1000), level: 'warn', kind: 'negStock', go: 'stock' });
  }
  for (const v of gateQueue(data, ids, now)) {
    if (v.waitMin >= 60) out.push({ id: `gate:${v.id}`, weight: Math.floor(v.waitMin / 60), mill: v.mill_id, millName: nameOf(v.mill_id), level: 'warn', kind: 'truckWait', plate: v.plate, minutes: v.waitMin });
  }
  for (const o of orderRows(data, ids, now)) {
    if (o.done || o.daysLeft == null || o.daysLeft > 2) continue;
    out.push({ id: `order:${o.id}`, weight: o.daysLeft > 0 ? 0 : 1 + Math.ceil(-o.daysLeft / 7), mill: o.mill_id, millName: nameOf(o.mill_id), level: o.daysLeft < 0 ? 'bad' : 'warn', kind: 'orderDue', buyerId: o.buyer_id, item: o.item, leftKg: o.leftKg, days: o.daysLeft, go: 'orders' });
  }
  out.push(...workAlerts(data, ids, now).map((a) => ({ ...a, millName: nameOf(a.mill) })));
  for (const p of permitRows(data, ids, now)) {
    if (p.daysLeft == null || p.daysLeft > 30) continue;
    out.push({ id: `permit:${p.id}`, weight: p.daysLeft > 7 ? 0 : p.daysLeft >= 0 ? 1 : 2 + Math.floor(-p.daysLeft / 30), mill: p.mill_id, millName: nameOf(p.mill_id), level: p.daysLeft <= 7 ? 'bad' : 'warn', kind: 'permit', name: p.name, days: p.daysLeft, go: 'permits' });
  }
  if (tax?.yearly && tax.yearly.daysLeft >= 0 && tax.yearly.daysLeft <= 14) out.push({ id: `yearly:${tax.yearly.due}`, weight: Number(tax.yearly.daysLeft <= 3), mill: null, level: tax.yearly.daysLeft <= 3 ? 'bad' : 'warn', kind: 'yearly', days: tax.yearly.daysLeft, due: tax.yearly.due, go: 'tax' });
  if (tax && tax.total > 0 && tax.daysLeft <= 5) out.push({ id: `tax:${tax.payBy}`, weight: Number(tax.daysLeft <= 1), mill: null, level: tax.daysLeft <= 1 ? 'bad' : 'warn', kind: 'tax', days: tax.daysLeft, total: tax.total, go: 'tax' });
  return worstFirst(out);
}
/** Hours after which paddy in a dryer, or in the sun, was most likely forgotten. */
const DRY_LONG = { machine: 24, sun: 72 };
/** Jasa giling, the dryer, harvests and late buyers. A person who may not read one of these has no rows of it. */
function workAlerts(data: OrgData, ids: Id[], now: number): Alert[] {
  const here = (r: { mill_id: Id; _pending?: boolean }) => ids.includes(r.mill_id) && !r._pending, warn = 'warn' as const;
  return [
    ...lotRows(data, now).filter((l) => here(l) && l.state === 'terms').map((l) => ({ id: `terms:${l.id}`, mill: l.mill_id, level: warn, kind: 'tollTerms', who: l.who, code: l.code, go: 'toll' as const })),
    ...lotRows(data, now).filter((l) => here(l) && l.state === 'hand' && l.left.rice > 0 && l.days >= 4).map((l) => ({ id: `hand:${l.id}`, weight: Math.floor(l.days / 7), mill: l.mill_id, level: warn, kind: 'tollHand', who: l.who, code: l.code, kg: l.left.rice, days: l.days, go: 'toll' as const })),
    ...plantingRows(data, now).filter((p) => here(p) && p.call).map((p) => ({ id: `harvest:${p.id}`, weight: Number(p.days <= 3), mill: p.mill_id, level: warn, kind: 'harvest', farmer: p.farmer, days: p.days, kg: p.expected_kg, go: 'harvest' as const })),
    ...buyerRows(data, ids, now).filter((b) => b.lateRp > 0).map((b) => ({ id: `late:${b.id}`, weight: Math.floor(b.lateDays / 7), mill: b.mill_id, level: b.lateDays > 14 ? 'bad' as const : warn, kind: 'buyerLate', buyer: b.name, rp: b.lateRp, days: b.lateDays, go: 'buyers' as const })),
    ...dryRows(data, now).filter((d) => here(d) && !d.done_at && d.hours > DRY_LONG[d.how]).map((d) => ({ id: `dry:${d.id}`, weight: Math.floor(d.hours / 24), mill: d.mill_id, level: warn, kind: 'dryLong', hours: Math.round(d.hours), kg: d.wet_kg, go: 'drying' as const })),
  ];
}
const RANK = { bad: 0, warn: 1 };
export const worstFirst = (list: Alert[]): Alert[] => list.sort((a, b) => RANK[a.level] - RANK[b.level]);

/** What people wrote: warnings, for the owner every open report, and for its writer the answer to a report. */
export function writtenAlerts(data: OrgData, me: Id | null, owner: boolean, now = Date.now()): Alert[] {
  const common = (r: NoticeRow) => ({ mill: r.mill_id, body: r.body, author: r.author, at: r.created_at, level: r.urgent || r.late ? 'bad' as const : 'warn' as const });
  const open = (kind: 'alert' | 'report') => noticeRows(data, kind, now).filter((r) => !r.done_at);
  return [
    ...open('alert').map((r) => ({ ...common(r), id: `own:${r.id}`, kind: 'own', notice: r.id, days: r.daysLeft, due: r.due_on })),
    ...(owner ? open('report').map((r) => ({ ...common(r), id: `report:${r.id}`, kind: 'report', notice: r.id, topic: r.topic, go: 'reports' as const })) : []),
    ...noticeRows(data, 'report', now).filter((r) => r.created_by === me && r.reply).map((r) => ({ ...common(r), id: `reply:${r.id}`, level: 'warn' as const, kind: 'replied', reply: r.reply, go: 'reports' as const })),
  ];
}
