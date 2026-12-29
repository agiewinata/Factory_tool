// The farmers of a mill: what each one sold here, what is still to pay them, and what they still owe.
import type { Farmer, Id, OrgData } from '../types';
import { live, memo, n } from './basics.ts';
import { advanceLeft, owed } from './money.ts';

export interface FarmerRow extends Farmer { loads: number; soldKg: number; soldRp: number; lastAt: string | null; /** Not paid to them yet. */ toPay: number; /** Their kasbon. */ owes: number }

/** Everyone in the list of this mill, who sold the most first. */
export function farmerRows(data: OrgData): FarmerRow[] {
  return memo(data, 'farmers', () => {
    const sold = new Map((data.sold ?? []).map((s) => [s.farmer_id, { loads: n(s.loads), kg: n(s.kg), rp: n(s.rp), last: s.last_at }]));
    const toPay = new Map<Id, number>(), advances = advanceLeft(data);
    for (const r of owed(data, data.mills.map((m) => m.id)).farmers.rows) toPay.set(r.farmer_id!, (toPay.get(r.farmer_id!) ?? 0) + r.payable);
    // What still waits on this phone counts too.
    for (const r of live(data.buys)) if (r._pending) {
      const s = sold.get(r.farmer_id) ?? { loads: 0, kg: 0, rp: 0, last: r.created_at };
      sold.set(r.farmer_id, { loads: s.loads + 1, kg: s.kg + n(r.net_kg), rp: s.rp + n(r.total_rp), last: r.created_at });
    }
    return live(data.farmers).map((f): FarmerRow => {
      const s = sold.get(f.id);
      return { ...f, loads: s?.loads ?? 0, soldKg: s?.kg ?? 0, soldRp: s?.rp ?? 0, lastAt: s?.last ?? null, toPay: toPay.get(f.id) ?? 0, owes: advances.get(f.id)?.left ?? 0 };
    }).sort((a, b) => b.soldKg - a.soldKg || a.name.localeCompare(b.name));
  });
}
