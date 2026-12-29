'use client';

// What was recorded today, the last 8 things.
import { useApp } from '@/lib/store';
import { clock } from '@/lib/model';
import { Empty } from '../ui/Layout';
import { HideButton, Waiting } from '../ui/Row';

export default function Timeline() {
  const { V, t, f } = useApp();
  if (!V.tl.length) return <Empty>{t('tlNone')}</Empty>;
  return (
    <div className="tl">
      {V.tl.slice(-8).map((e, i) => (
        <div key={e.id} className="reveal" style={{ animationDelay: `${i * 0.06}s` }}>
          <time>{clock(e.at)}</time>
          <p className="tlp">
            <span>{t('ev')[e.kind](e, f, t('items'))}<Waiting r={{ _pending: e.pending }} /></span>
            {!e.pending && e.kind !== 'truck' && V.canAt(e.millId, 'hide') && <HideButton table={e.table} id={e.id} className="hide" />}
          </p>
          <small>{e.mill}</small>
        </div>
      ))}
    </div>
  );
}
