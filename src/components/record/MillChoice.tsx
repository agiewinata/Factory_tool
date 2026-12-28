'use client';

// "Which mill?": only shows when this person may record at more than one. A saved record stays at its mill.
import { useApp } from '@/lib/store';
import { millsFor, type Flow } from '@/lib/flow';
import type { Id } from '@/lib/types';

export default function MillChoice({ flow, pickMill }: { flow: Flow; pickMill: (id: Id) => void }) {
  const app = useApp();
  const { V, t, f, isId } = app;
  const mills = millsFor(app, flow.kind);
  if (mills.length < 2 || flow.wrong) return null;
  const today = (id: Id) => {
    const s = V.snapOf(id)!;
    return flow.kind === 'sell' ? `${f.tn(s.stock.rice)} ${isId ? 'beras di gudang' : 'rice in stock'}` : `${f.tn(s.paddyInKg)} ${isId ? 'masuk hari ini' : 'in today'}`;
  };
  return (
    <>
      <h2>{t('which')}</h2>
      <div style={{ margin: '8px 0 18px' }}>
        {mills.map((m) => (
          <button key={m.id} className="choice" data-fm={m.id} aria-pressed={flow.mill === m.id} onClick={() => pickMill(m.id)}>
            <span className="rad" /><span style={{ flex: 1 }}>{m.name}<small>{today(m.id)}</small></span>
          </button>
        ))}
      </div>
    </>
  );
}
