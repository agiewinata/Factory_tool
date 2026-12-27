'use client';

// The five farmers whose paddy gives the most rice.
import { useApp } from '@/lib/store';
import { Empty } from '../ui/Layout';

export default function BestFarmers() {
  const { V, t, f } = useApp();
  const top = V.farmers.slice(0, 5);
  if (!top.length) return <Empty>{t('farmerNone')}</Empty>;
  // The yields lie close together, so the bars start just below the lowest one.
  const low = Math.min(...top.map((r) => r.yield)) - 2, high = Math.max(...top.map((r) => r.yield)) + 0.5;
  return (
    <>
      <p className="lab" style={{ marginTop: 8 }}>{t('farmerSub')}</p>
      {top.map((r, i) => (
        <div key={r.id} className="e-rk">
          <span className="p">{i + 1}</span>
          <span>{r.name}<small className="lab" style={{ display: 'block', fontSize: 12.5 }}>{r.village}</small></span>
          <span className="bar">
            <i style={{ width: `${((r.yield - low) / (high - low)) * 100}%`, animationDelay: `${i * 0.08}s`, background: i === top.length - 1 && top.length > 2 ? 'var(--bad)' : undefined }} />
          </span>
          <b>{f.pct(r.yield)}</b>
        </div>
      ))}
    </>
  );
}
