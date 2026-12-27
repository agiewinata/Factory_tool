// The profit report: what the rice milled in a period was worth, what it cost, and what is left.
import type { Mill, OrgData } from '../types';
import { dayOf } from './daily.ts';
import { millTerms } from './mill.ts';
import { margin } from './price.ts';
import { addDays } from './time.ts';

export interface ProfitReport {
  riceKg: number; saleRp: number; bypRp: number; paddyRp: number; millRp: number; profit: number;
  /** Rice of days when a price or the yield was still unknown; it is not in the sums. */
  unknownKg: number;
}

/** Adds up every day from `from` to `to`, each at the prices of that time. The parts add up to the same profit as the calendar shows. */
export function profitReport(data: OrgData, mills: Mill[], from: string, to: string): ProfitReport {
  const sum: ProfitReport = { riceKg: 0, saleRp: 0, bypRp: 0, paddyRp: 0, millRp: 0, profit: 0, unknownKg: 0 };
  for (let day = from; day <= to; day = addDays(day, 1)) {
    for (const mill of mills) {
      const kg = dayOf(data, mill.id, day).riceKg;
      if (!kg) continue;
      const c = millTerms(data, mill, day), g = margin(c);
      if (g == null) { sum.unknownKg += kg; continue; }
      sum.riceKg += kg;
      sum.saleRp += kg * c.sell!;
      sum.bypRp += kg * c.byp;
      sum.paddyRp += kg * (c.paddy! / (c.yield! / 100));
      sum.millRp += kg * c.proc;
      sum.profit += kg * g;
    }
  }
  return sum;
}
