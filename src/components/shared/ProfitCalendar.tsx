'use client';

// The last 8 weeks as small squares: the darker, the more profit. Red is a loss.
import { useApp } from '@/lib/store';
import type { DayProfit } from '@/lib/model';

export default function ProfitCalendar() {
  const { V, t, f } = useApp();
  const days = V.cal;
  const profits = days.filter((x) => x.active).map((x) => x.value ?? 0).filter((v) => v > 0).sort((a, b) => a - b);
  // The days with a profit are split in three equal groups: small, middle and big.
  const at = (part: number) => profits[Math.floor(part * (profits.length - 1))] ?? 0;
  const color = (x: DayProfit) => (!x.active || x.value == null ? 'var(--soft)'
    : x.value < 0 ? 'var(--bad)' : x.value < at(0.33) ? 'var(--line)' : x.value < at(0.66) ? 'var(--ink3)' : 'var(--ink)');
  return (
    <>
      <div className="e-hd"><span className="e-big">{t('calN')(profits.length, days.length)}</span><span className="lab">{t('all').toLowerCase()}</span></div>
      <div className="e-cal" role="img" aria-label={t('cal')}>
        {days.map((x, i) => (
          <i
            key={x.day} className={i === days.length - 1 ? 'td' : ''} title={`${f.dateShort(x.day)}: ${x.active ? f.jt(x.value) : t('noMill')}`}
            style={{ background: color(x), animationDelay: `${i * 0.012}s` }}
          />
        ))}
      </div>
      <div className="e-cl">
        {t('loss')} <i style={{ background: 'var(--bad)' }} /><i style={{ background: 'var(--line)' }} /><i style={{ background: 'var(--ink3)' }} /><i style={{ background: 'var(--ink)' }} /> {t('bigP')}
      </div>
    </>
  );
}
