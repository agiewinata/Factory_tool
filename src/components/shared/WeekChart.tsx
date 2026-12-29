'use client';

// Profit of the last 7 days: a bar up for a profit, down for a loss. Tapping a day shows its amount.
import { set, useApp } from '@/lib/store';
import { Roll, useGrown } from '../ui/motion';

/** `pre` starts the ids: 'pw' on the phone, 'ww' on the web. */
export default function WeekChart({ pre }: { pre: string }) {
  const { S, V, t, f } = useApp();
  const values = V.week.map((x) => x.value ?? 0);
  const most = Math.max(0, ...values), least = Math.min(0, ...values), total = values.reduce((a, b) => a + b, 0);
  const picked = V.week[S.week];
  return (
    <>
      <div className="wkv">
        <span id={`${pre}-wl`}>{f.weekday(picked.day)}</span>
        <Roll id={`${pre}-wv`} className={(picked.value ?? 0) >= 0 ? '' : 'neg'} text={f.jt(picked.value)} />
      </div>
      <div className="week" role="group">
        {V.week.map((x, i) => (
          <button
            key={x.day} className={`wk ${i === 6 ? 'today' : ''}`} data-wk={i} data-pre={pre}
            aria-pressed={i === S.week} aria-label={f.weekday(x.day)} onClick={() => set({ week: i })}
          >
            <span className="pa"><Column h={values[i] > 0 && most ? (values[i] / most) * 100 : 0} /></span>
            <span className="na"><Column h={values[i] < 0 && least ? (values[i] / least) * 100 : 0} /></span>
            <small>{f.weekday(x.day)}</small>
          </button>
        ))}
      </div>
      <p className="lab" style={{ marginTop: 12 }}>{t('weekTot')(f.jt(total))}</p>
    </>
  );
}

/** A bar that grows to `h` percent of the height. */
function Column({ h }: { h: number }) {
  const grown = useGrown();
  return <i style={{ height: grown ? `${h}%` : undefined }} />;
}
