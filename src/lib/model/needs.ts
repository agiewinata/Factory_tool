// What needs a look, with equal things put together: four low yields are one line that opens into four.
import type { Alert } from './alerts.ts';

/** These are only done once someone does what they ask for, so nobody can wave them away. */
export const STAYS = new Set(['okWait', 'orderDue']);

export interface Need { kind: string; level: 'bad' | 'warn'; items: Alert[] }

/** One entry per kind, in the order in which the first of each came: the most urgent on top. */
export function groupNeeds(alerts: Alert[]): Need[] {
  const kinds = new Map<string, Need>();
  for (const a of alerts) {
    const need = kinds.get(a.kind);
    if (need) need.items.push(a);
    else kinds.set(a.kind, { kind: a.kind, level: a.level, items: [a] });
  }
  return [...kinds.values()];
}
