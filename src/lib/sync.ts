// Small helpers for saving and syncing, kept free of browser and database code so they can be tested.
import type { Id } from './types';

type Rows<T> = T[] | null | undefined;

/** A random id. crypto.randomUUID only works on https or localhost, so fall back for a phone on plain http. */
export function uuid(): string {
  if (globalThis.crypto?.randomUUID as unknown) {
    try { return crypto.randomUUID(); } catch { /* not a secure page */ }
  }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Codes the server gives when it read the request and said no: Postgres codes (like 42501), and its own. */
const REFUSED = /^([0-9A-Z]{5}|bad_request|too_big|not_found)$/;
/**
 * Should a failed save be tried again later? Yes when the server could not be reached, was busy, or the login had run out.
 * No only when the server itself said that the record is wrong or not allowed.
 */
export function isRetryable(e: any): boolean {
  const status = Number(e?.status ?? 0);
  return [401, 408, 429].includes(status) || status >= 500 || !REFUSED.test(e?.code || '');
}

/** Add changed records to the ones we have: replace by id, drop hidden ones and ones older than the cutoff. */
export function mergeRows<T extends { id: Id; created_at: string; deleted_at?: string | null }>(have: Rows<T>, changed: Rows<T>, cutoffMs: number): T[] {
  const map = new Map((have || []).map((r) => [r.id, r]));
  for (const r of changed || []) {
    if (r.deleted_at) map.delete(r.id);
    else map.set(r.id, r);
  }
  return [...map.values()].filter((r) => Date.parse(r.created_at) >= cutoffMs);
}

/** The newest change time among these records, or null if they carry none. */
export function newestChange(rows: Rows<{ updated_at?: string | null }>): number | null {
  let best: number | null = null;
  for (const r of rows || []) {
    if (!r.updated_at) return null; // the database has no change times yet: load everything
    const t = Date.parse(r.updated_at);
    if (best == null || t > best) best = t;
  }
  return best;
}
