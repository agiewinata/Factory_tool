'use client';

// The mills side by side: yield, cost per kg, or rice today. The best one has the gold bar.
import { set, useApp } from '@/lib/store';
import type { MillSnapshot } from '@/lib/model';
import type { View } from '@/lib/view';
import { Tabs } from '../ui/Layout';
import { Bar } from '../ui/motion';

export default function Compare({ views }: { views: View[] }) {
  const { S, t, f } = useApp(), snaps = views.map((v) => v.snap);
  const by = S.cmp;
  const valueOf = (s: MillSnapshot) => (by === 'yield' ? s.terms.yield : by === 'cost' ? s.cost : s.riceKg);
  const show = by === 'yield' ? f.pct : by === 'cost' ? f.rp : f.tn;

  const known = snaps.map(valueOf).filter((v) => v != null);
  const most = Math.max(...known, 0);
  // Yields and costs lie close together, so their bars start just below the lowest one.
  const from = by === 'riceToday' ? 0 : Math.min(...known) * (by === 'cost' ? 0.93 : 0.96);
  const best = by === 'cost' ? Math.min(...known) : Math.max(...known);
  const bestMill = snaps.find((s) => valueOf(s) === best)?.id;
  return (
    <>
      <Tabs attr="cmp" value={by} onPick={(cmp) => set({ cmp })} items={(['yield', 'cost', 'riceToday'] as const).map((k) => [k, t(k)] as const)} />
      {/* the key lets the bars grow in again for each tab */}
      <div className="bars" key={by}>
        {snaps.map((s) => {
          const v = valueOf(s);
          return (
            <div key={s.id} className="b">
              <span>{s.name}</span>
              <div className="ruler"><span className="base" /><Bar as="span" className={`fill ${s.id === bestMill ? 'a' : ''}`} w={v && most > from ? Math.max(2, ((v - from) / (most - from)) * 100) : 0} /></div>
              <b>{show(v as number)}</b>
            </div>
          );
        })}
      </div>
    </>
  );
}
