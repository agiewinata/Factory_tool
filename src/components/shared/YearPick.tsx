'use client';

// One year back or on, from the first year with records up to this year.
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';

export function YearPick({ year, onPick }: { year: number; onPick: (year: number) => void }) {
  const { V, data, t } = useApp();
  const now = Number(V.day.slice(0, 4)), first = data.firstYear ?? now;
  return (
    <div className="yearpick">
      <button data-year-back disabled={year <= first} onClick={() => onPick(year - 1)} aria-label={t('calBack')}><Icon name="back" /></button>
      <b data-year>{year}</b>
      <button data-year-next disabled={year >= now} onClick={() => onPick(year + 1)} aria-label={t('calNext')}><Icon name="chev" /></button>
    </div>
  );
}
