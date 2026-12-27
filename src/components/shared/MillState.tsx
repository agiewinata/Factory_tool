'use client';

import type { MillSnapshot } from '@/lib/model';
import { useApp } from '@/lib/store';

const TONE = { run: 'pos', alert: 'neg', pause: 'lab' } as const;
/** Milling today, needs a look, or not milling yet today. */
export function MillState({ s }: { s: MillSnapshot }) {
  const { V, t } = useApp();
  const st = V.status(s);
  return <span className={TONE[st]}>{t(st)}</span>;
}
