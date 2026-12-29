'use client';

// Money that is not paid yet: to farmers, and from buyers.
import type { OwedList } from '@/lib/model';
import { useApp } from '@/lib/store';
import type { View } from '@/lib/view';
import { Heading } from '../ui/Layout';
import PageLink from '../ui/PageLink';

/** The two totals side by side, of the open mill or of several `views` together. */
export function OwedFigures({ views }: { views?: View[] }) {
  const { V, t, f } = useApp();
  const both = (views ?? [V]).flatMap((v) => v.owed ?? []);
  const add = (lists: OwedList[]) => ({ total: lists.reduce((a, l) => a + l.total, 0), count: lists.reduce((a, l) => a + l.rows.length, 0) });
  const farmers = add(both.map((o) => o.farmers)), buyers = add(both.map((o) => o.buyers));
  return (
    <div className="duo owed">
      <div><span className="lab">{t('toFarmers')}</span><b className={farmers.total ? 'neg' : ''}>{f.jt(farmers.total)}</b><small className="lab">{t('nRec')(farmers.count)}</small></div>
      <div><span className="lab">{t('fromBuyers')}</span><b className={buyers.total ? 'wrn' : ''}>{f.jt(buyers.total)}</b><small className="lab">{t('nRec')(buyers.count)}</small></div>
    </div>
  );
}

/** The same with a heading and a link to the payments page. */
export default function OwedSummary() {
  const { V, t } = useApp();
  if (!V.owed) return null;
  return <><Heading extra={<PageLink to="payments">{t('view')}</PageLink>}>{t('owedT')}</Heading><OwedFigures /></>;
}
