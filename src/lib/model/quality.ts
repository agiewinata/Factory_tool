// The quality of a batch of rice next to the official classes: Peraturan Badan Pangan Nasional 2/2023 about the quality of rice
// (peraturan.go.id/files/bn176-2023.pdf). It only says what was measured: whether a batch may carry a class is not decided here.
import type { Id, OrgData, QualitySheet } from '../types';
import { live, memo, n } from './basics.ts';

export type Measure = 'water_pct' | 'broken_pct' | 'menir_pct' | 'polish_pct' | 'other_pct' | 'paddy_grains' | 'dirt_pct';
export type Grade = 'premium' | 'medium';
/** [premium, medium]: at most this much; for polishing at least. */
export const CLASSES: Record<Measure, [premium: number, medium: number]> = {
  water_pct: [14, 14], broken_pct: [15, 25], menir_pct: [0.5, 2], polish_pct: [95, 95], other_pct: [1, 4], paddy_grains: [0, 1], dirt_pct: [0, 0.05],
};
export const MEASURES = Object.keys(CLASSES) as Measure[];
const AT_LEAST: Measure[] = ['polish_pct'];

export interface Check { key: Measure; value: number | null; premium: number; medium: number; /** The best class this number fits; null: neither. */ fits: Grade | null }
export interface Graded { grade: Grade | null; checks: Check[]; /** Not measured, so nothing is said about it. */ missing: Measure[]; /** What keeps it from a better class. */ tooMuch: Measure[] }

/** Which class the numbers fit: premium, medium or neither, counting only what was measured. */
export function gradeOf(sheet: Partial<Record<Measure, number | null>>): Graded {
  const checks = MEASURES.map((key): Check => {
    const [premium, medium] = CLASSES[key], value = sheet[key] == null ? null : n(sheet[key]);
    const within = (limit: number) => value != null && (AT_LEAST.includes(key) ? value >= limit : value <= limit);
    return { key, value, premium, medium, fits: within(premium) ? 'premium' : within(medium) ? 'medium' : null };
  });
  const known = checks.filter((c) => c.value != null);
  const grade = known.every((c) => c.fits === 'premium') ? 'premium' : known.every((c) => c.fits) ? 'medium' : null;
  return { grade, checks, missing: checks.filter((c) => c.value == null).map((c) => c.key), tooMuch: known.filter((c) => c.fits !== 'premium').map((c) => c.key) };
}

/** A batch: one milling result of the mill's own paddy, or of somebody else's. */
export interface Batch { id: Id; toll: boolean; at: string; riceKg: number; who: string; sheet: SheetRow | null }
export interface SheetRow extends QualitySheet, Graded { riceKg: number; who: string; toll: boolean; /** How much of it was sold, to how many buyers. */ soldKg: number; buyers: number }

/** The batches of the days that are on this phone, newest first, each with its sheet when it was measured. */
export function batches(data: OrgData): Batch[] {
  return memo(data, 'batches', () => {
    const farmers = new Map(data.farmers.map((f) => [f.id, f.name])), owners = new Map((data.tollOwners ?? []).map((o) => [o.id, o.name])), lots = new Map((data.tollLots ?? []).map((l) => [l.id, l.owner_id]));
    const sheets = new Map(live(data.sheets).map((s) => [s.run_id ?? s.toll_run_id, s]));
    const sold = new Map<Id, { kg: number; buyers: Set<Id> }>();
    for (const s of live(data.sales)) if (s.sheet_id) {
      const x = sold.get(s.sheet_id) ?? { kg: 0, buyers: new Set<Id>() };
      x.kg += n(s.kg); x.buyers.add(s.buyer_id); sold.set(s.sheet_id, x);
    }
    const batch = (r: { id: Id; created_at: string; rice_kg: number }, toll: boolean, who: string): Batch => {
      const sheet = sheets.get(r.id), gone = sheet && sold.get(sheet.id), riceKg = n(r.rice_kg);
      return { id: r.id, toll, at: r.created_at, riceKg, who, sheet: sheet ? { ...sheet, ...gradeOf(sheet), riceKg, who, toll, soldKg: gone?.kg ?? 0, buyers: gone?.buyers.size ?? 0 } : null };
    };
    return [
      ...live(data.runs).map((r) => batch(r, false, farmers.get(r.farmer_id!) ?? '')), ...live(data.tollRuns).map((r) => batch(r, true, owners.get(lots.get(r.lot_id)!) ?? '')),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
  });
}
export const sheetRows = (data: OrgData): SheetRow[] => batches(data).flatMap((b) => (b.sheet ? [b.sheet] : []));
