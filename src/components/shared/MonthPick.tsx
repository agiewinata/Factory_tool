'use client';

// Picking a month of longer ago, and what stands in place of its list while it loads.
import type { ReactNode } from 'react';
import { monthsBack } from '@/lib/model';
import { useApp, type OldRow } from '@/lib/store';
import { Pick } from '../ui/Form';
import { Empty } from '../ui/Layout';

const MONTHS = 36;
/** `usual`: the words for what shows when no month is picked. `label`: another name for the box. */
export function MonthPick({ value, onPick, usual, label }: { value: string; onPick: (month: string) => void; usual: string; label?: string }) {
  const { V, t, f } = useApp();
  const options = [['', usual] as const, ...monthsBack(V.day, MONTHS).map((m) => [m, f.monthYear(`${m}-15`)] as const)];
  return <Pick name="month" label={label ?? t('monthL')} data-month value={value} options={options} onChange={(e) => onPick(e.target.value)} />;
}
/** The list of a picked month once it is there. */
export function OldMonth<T>({ rows, children }: { rows: OldRow[] | 'failed' | null; children: (rows: T[]) => ReactNode }) {
  const { t } = useApp();
  if (rows === null) return <Empty>{t('loading')}</Empty>;
  return rows === 'failed' ? <Empty>{t('needSignal')}</Empty> : children(rows as unknown as T[]);
}
