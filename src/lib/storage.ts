// What this browser remembers: language and choices, a copy of each company's records (so the app opens with no signal),
// and the records that still wait to be sent (outbox.ts).
import type { Id, OrgData } from './types';

export const saved: { get<T>(key: string, otherwise: T): T; set(key: string, value: unknown): void; remove(key: string): void } = {
  get: (key, otherwise) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : otherwise; } catch { return otherwise; } },
  set: (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full: keep going */ } },
  remove: (key) => { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

const COPY = 'giling:data:';
export const savedCompany = (org: Id): OrgData | null => saved.get<OrgData | null>(COPY + org, null);
export const saveCompany = (data: OrgData): void => saved.set(COPY + data.orgId, data);

/** Forgets the saved copies of every company, except the ones to keep. Records that were not sent yet always stay. */
export function forgetCompanies(keep: Id[] = []): void {
  try {
    Object.keys(localStorage).filter((key) => key.startsWith(COPY) && !keep.includes(key.slice(COPY.length))).forEach(saved.remove);
  } catch { /* ignore */ }
}
