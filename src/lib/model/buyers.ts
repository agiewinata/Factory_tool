// Buyers on credit: who owes how much, since when, until when, and how far they are from their limit.
import type { Buyer, Id, OrgData } from '../types';
import { live, memo, n } from './basics.ts';
import { owed, type OwedRow } from './money.ts';
import { dayKey, daysBetween } from './time.ts';

export interface Bill extends OwedRow { /** Days past the day it had to be paid; null: no day was agreed. */ late: number | null }
export interface BuyerRow extends Buyer {
  bills: Bill[]; owes: number; lateRp: number; /** The longest a bill is late. */ lateDays: number; oldest: number; over: boolean; room: number | null;
  /** Days since somebody asked them to pay. */
  remindedDays: number | null;
}
/** Every buyer, the one who is latest with the most money first. */
export function buyerRows(data: OrgData, millIds: Id[], now = Date.now()): BuyerRow[] {
  return memo(data, `owing|${dayKey(now)}|${millIds.join()}`, () => {
    const today = dayKey(now), bills = new Map<Id, Bill[]>();
    for (const r of owed(data, millIds, now).buyers.rows) {
      const late = r.due_on ? daysBetween(String(r.due_on).slice(0, 10), today) : null;
      bills.set(r.buyer_id!, [...(bills.get(r.buyer_id!) ?? []), { ...r, late }]);
    }
    return live(data.buyers).map((b): BuyerRow => {
      const mine = bills.get(b.id) ?? [], isLate = mine.filter((r) => (r.late ?? 0) > 0), owes = mine.reduce((a, r) => a + r.payable, 0), limit = b.limit_rp == null ? null : n(b.limit_rp);
      return {
        ...b, bills: mine, owes, lateRp: isLate.reduce((a, r) => a + r.payable, 0), lateDays: Math.max(0, ...isLate.map((r) => r.late!)), oldest: Math.max(0, ...mine.map((r) => r.days)),
        over: limit != null && owes > limit, room: limit == null ? null : Math.max(0, limit - owes), remindedDays: b.reminded_at ? Math.max(0, daysBetween(dayKey(b.reminded_at), today)) : null,
      };
    }).sort((a, b) => b.lateRp - a.lateRp || b.owes - a.owes || a.name.localeCompare(b.name));
  });
}
