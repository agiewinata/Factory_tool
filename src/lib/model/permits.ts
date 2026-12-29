// Business permits, and how many days each one has left.
import type { Id, OrgData, Permit, PermitKind } from '../types';
import { live, memo } from './basics.ts';
import { dayKey, daysBetween } from './time.ts';

export type PermitRow = Permit & { daysLeft: number | null; state: 'gone' | 'soon' | 'ok' | 'none' };

/** Permits a rice mill usually needs, in the order they are usually done. */
export const PERMIT_KINDS: PermitKind[] = ['nib', 'standard', 'env', 'building', 'scale', 'bpjs', 'k3', 'halal', 'food', 'land', 'other'];
/** Which of these to suggest: every company needs these; halal and food permits only for packed rice. */
export const PERMIT_CORE: PermitKind[] = ['nib', 'env', 'building', 'scale', 'bpjs', 'land'];

/**
 * Permits with how many days are left: [{ ...permit, daysLeft, state: 'gone' | 'soon' | 'ok' | 'none' }], soonest first.
 * soon = ends within 60 days. none = no end date (like the NIB).
 */
export function permitRows(data: OrgData, millIds: Id[], now = Date.now()): PermitRow[] {
  return memo(data, `permits:${millIds.join(',')}:${dayKey(now)}`, () => {
    const today = dayKey(now);
    return live(data.permits)
      .filter((p) => !p.mill_id || millIds.includes(p.mill_id))
      .map((p): PermitRow => {
        const daysLeft = p.expires_on ? daysBetween(today, p.expires_on) : null;
        return { ...p, daysLeft, state: daysLeft == null ? 'none' : daysLeft < 0 ? 'gone' : daysLeft <= 60 ? 'soon' : 'ok' };
      })
      .sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || (a.name < b.name ? -1 : 1));
  });
}
