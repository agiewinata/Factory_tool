'use client';

// What was recorded today, the last 8 things: at the open mill, or (`rows`, with the names of the mills) at all of them.
import { useApp } from '@/lib/store';
import { clock, type TimelineEvent } from '@/lib/model';
import { Empty } from '../ui/Layout';
import { HideButton, Waiting } from '../ui/Row';

export default function Timeline({ rows, named = false }: { rows?: TimelineEvent[]; named?: boolean }) {
  const { V, viewOf, t, f } = useApp();
  const list = rows ?? V.tl;
  if (!list.length) return <Empty>{t('tlNone')}</Empty>;
  return (
    <div className="tl">
      {list.slice(-8).map((e, i) => (
        <div key={e.id} className="reveal" style={{ animationDelay: `${i * 0.06}s` }}>
          <time>{clock(e.at)}</time>
          <p className="tlp">
            <span>{t('ev')[e.kind](e, f, t('items'))}<Waiting r={{ _pending: e.pending }} /></span>
            {!e.pending && e.kind !== 'truck' && viewOf(e.millId).canSee('hide') && <HideButton table={e.table} id={e.id} className="hide" />}
          </p>
          {named && <small>{e.mill}</small>}
        </div>
      ))}
    </div>
  );
}
