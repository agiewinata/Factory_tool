// Small helpers that all the sums share. Only for the files in this folder: model.ts does not pass them on.

export type Rows<T> = T[] | null | undefined;
export type Dated = { created_at: string };
export type Hideable = { deleted_at?: string | null };

export const DAY = 86400000;
export const n = (v: unknown): number => (v == null || v === '' ? 0 : Number(v));
export const live = <T extends Hideable>(rows: Rows<T>): T[] => (rows || []).filter((r) => !r.deleted_at);

const MEMO = new WeakMap<object, Map<string, any>>();
/** Remember a result per data object and key, so the same sum is not worked out twice per screen. */
export function memo<T>(data: object, key: string, make: () => T): T {
  let m = MEMO.get(data);
  if (!m) MEMO.set(data, (m = new Map()));
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}
