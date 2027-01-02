// Jasa giling: milling paddy that belongs to somebody else. What has to go back to them, what the mill may keep, and the fee.
// The same sums as in db/20_toll_milling.sql. It never mixes with the mill's own stock and profit: only the fee is income.
import type { Id, Item, OrgData, OwnerKind, TollFee, TollLot, TollOut, TollOwner, TollRun, TollTerms } from '../types';
import { live, memo, n } from './basics.ts';
import { dayKey, daysBetween } from './time.ts';

export const OWNER_KINDS: OwnerKind[] = ['farmer', 'trader', 'bulog', 'other'];
export const FEE_HOWS = ['paddy', 'rice', 'share'] as const;
export const TOLL_ITEMS = ['rice', 'broken', 'bran', 'husk', 'paddy'] as const satisfies Item[];
type Goods = Record<Item, number>;

/** One kilo decimal, like the database keeps it. */
export const kilos = (v: number): number => Math.round((v + Number.EPSILON) * 10) / 10;

/** What one milling result means for both sides. Null: nothing was agreed yet, or this person may not see it. */
export interface TollResult { /** Rice that goes back. */ dueKg: number; /** Rice the mill keeps; below 0 the mill makes it up. */ keptKg: number; feeRp: number }
export function tollResult(run: Pick<TollRun, 'paddy_kg' | 'rice_kg'>, terms: TollTerms | undefined): TollResult | null {
  if (!terms) return null;
  const paddy = n(run.paddy_kg), rice = n(run.rice_kg);
  const base = kilos(terms.rice_pct ? (paddy * n(terms.rice_pct)) / 100 : rice), dueKg = kilos(base * (1 - n(terms.fee_pct) / 100));
  const feeRp = { paddy: Math.round(paddy * n(terms.fee_rp)), rice: Math.round(base * n(terms.fee_rp)), share: 0 }[terms.fee_how];
  return { dueKg, keptKg: kilos(rice - dueKg), feeRp };
}

/** Where a lot stands: the next thing to do with it. */
export type LotState = 'terms' | 'mill' | 'hand' | 'pay' | 'done';
export interface LotRow extends TollLot {
  who: string; terms: TollTerms | undefined; runs: TollRun[]; outs: TollOut[]; fees: TollFee[];
  milledKg: number; riceKg: number; /** Water that the dryer took out. */ driedKg: number;
  /** What is still here of theirs. */
  left: Goods; feeRp: number; feeLeft: number; state: LotState; days: number;
}

const ORDER: LotState[] = ['hand', 'pay', 'terms', 'mill', 'done'];
/** Every lot of this mill, the ones that need something first. */
export function lotRows(data: OrgData, now = Date.now()): LotRow[] {
  return memo(data, `lots|${dayKey(now)}`, () => lotRowsNow(data, now));
}
function lotRowsNow(data: OrgData, now: number): LotRow[] {
  const owners = new Map((data.tollOwners ?? []).map((o) => [o.id, o.name])), terms = new Map((data.tollTerms ?? []).map((x) => [x.id, x]));
  const ofLot = <T extends { lot_id: Id | null; deleted_at?: string | null; created_at: string }>(rows: T[] | undefined) => {
    const lots = new Map<Id, T[]>();
    for (const r of live(rows)) if (r.lot_id) lots.set(r.lot_id, [...(lots.get(r.lot_id) ?? []), r]);
    return (id: Id) => (lots.get(id) ?? []).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  };
  const runsOf = ofLot(data.tollRuns), outsOf = ofLot(data.tollOuts), feesOf = ofLot(data.tollFees), driedOf = ofLot(data.drying);
  return live(data.tollLots).map((lot): LotRow => {
    const runs = runsOf(lot.id), outs = outsOf(lot.id), fees = feesOf(lot.id), deal = terms.get(termsIdOf(data, lot)!);
    const left: Goods = { paddy: 0, rice: 0, broken: 0, bran: 0, husk: 0 };
    let feeRp = 0;
    for (const r of runs) {
      const x = tollResult(r, deal);
      left.rice += x?.dueKg ?? 0; feeRp += x?.feeRp ?? 0;
      if (deal?.extras === 'owner') { left.broken += n(r.broken_kg); left.bran += n(r.bran_kg); left.husk += n(r.husk_kg); }
    }
    const sum = (rows: object[], key: string) => rows.reduce((a: number, r) => a + n((r as Record<string, unknown>)[key]), 0);
    const milledKg = sum(runs, 'paddy_kg'), driedKg = driedOf(lot.id).reduce((a, d) => a + (d.done_at ? n(d.wet_kg) - n(d.dry_kg) : 0), 0);
    left.paddy = n(lot.paddy_kg) - milledKg - driedKg;
    for (const o of outs) left[o.item] -= n(o.kg);
    for (const k of TOLL_ITEMS) left[k] = Math.max(0, kilos(left[k]));
    const feeLeft = Math.max(0, feeRp - sum(fees, 'amount_rp'));
    return {
      ...lot, who: owners.get(lot.owner_id) ?? '–', terms: deal, runs, outs, fees, milledKg, driedKg, riceKg: sum(runs, 'rice_kg'), left, feeRp, feeLeft,
      state: stateOf(lot, left, feeLeft, runs, !!deal, !!data.tollTerms?.length), days: Math.max(0, daysBetween(dayKey(lot.created_at), dayKey(now))),
    };
  }).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (a.created_at < b.created_at ? 1 : -1));
}
/** The server gives a new lot the newest terms of its owner; a lot that still waits on this phone gets them here. */
const termsIdOf = (data: OrgData, lot: TollLot): Id | null => lot.terms_id ?? (lot._pending
  ? live(data.tollTerms).filter((x) => x.owner_id === lot.owner_id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]?.id ?? null : null);

function stateOf(lot: TollLot, left: Goods, feeLeft: number, runs: TollRun[], agreed: boolean, seesTerms: boolean): LotState {
  if (lot.closed_at || lot.settled_at) return 'done';
  if (left.paddy > 0.05) return agreed || !seesTerms ? 'mill' : 'terms';
  if (!agreed) return seesTerms ? 'terms' : runs.length ? 'hand' : 'mill';
  if (left.rice + left.broken + left.bran + left.husk > 0.05) return 'hand';
  return feeLeft ? 'pay' : 'done';
}

/** Everything of all lots together that is still here or still open. */
export interface TollTotals { open: number; paddyKg: number; riceKg: number; feeLeft: number }
export function tollTotals(rows: LotRow[]): TollTotals {
  const open = rows.filter((r) => r.state !== 'done');
  return { open: open.length, paddyKg: open.reduce((a, r) => a + r.left.paddy, 0), riceKg: open.reduce((a, r) => a + r.left.rice, 0), feeLeft: open.reduce((a, r) => a + r.feeLeft, 0) };
}

/** One owner over the lots that are on this phone: everything that is open, and the last 90 days. */
export interface OwnerRow extends TollOwner { lots: number; paddyKg: number; milledKg: number; backKg: number; leftKg: number; feeLeft: number; terms: TollTerms | undefined }
export function ownerRows(data: OrgData, rows: LotRow[]): OwnerRow[] {
  const newest = new Map<Id, TollTerms>();
  for (const x of live(data.tollTerms)) if ((newest.get(x.owner_id)?.created_at ?? '') < x.created_at) newest.set(x.owner_id, x);
  return live(data.tollOwners).map((o) => {
    const mine = rows.filter((r) => r.owner_id === o.id), sum = (of: (r: LotRow) => number) => mine.reduce((a, r) => a + of(r), 0);
    return {
      ...o, lots: mine.length, terms: newest.get(o.id), paddyKg: sum((r) => n(r.paddy_kg)), milledKg: sum((r) => r.milledKg), leftKg: sum((r) => (r.closed_at ? 0 : r.left.rice)), feeLeft: sum((r) => (r.closed_at ? 0 : r.feeLeft)),
      backKg: sum((r) => r.outs.filter((x) => x.item === 'rice').reduce((a, x) => a + n(x.kg), 0)),
    };
  }).sort((a, b) => b.paddyKg - a.paddyKg || a.name.localeCompare(b.name));
}
