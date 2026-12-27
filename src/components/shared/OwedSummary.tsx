'use client';

// Money that is not paid yet: to farmers, and from buyers.
import { useApp } from '@/lib/store';
import { Heading } from '../ui/Layout';
import PageLink from '../ui/PageLink';

/** The two totals side by side. */
export function OwedFigures() {
  const { V, t, f } = useApp();
  if (!V.owed) return null;
  const { farmers, buyers } = V.owed;
  return (
    <div className="duo owed">
      <div><span className="lab">{t('toFarmers')}</span><b className={farmers.total ? 'neg' : ''}>{f.jt(farmers.total)}</b><small className="lab">{t('nRec')(farmers.rows.length)}</small></div>
      <div><span className="lab">{t('fromBuyers')}</span><b className={buyers.total ? 'wrn' : ''}>{f.jt(buyers.total)}</b><small className="lab">{t('nRec')(buyers.rows.length)}</small></div>
    </div>
  );
}

/** The same with a heading and a link to the payments page. */
export default function OwedSummary() {
  const { V, t } = useApp();
  if (!V.owed) return null;
  return <><Heading extra={<PageLink to="payments">{t('view')}</PageLink>}>{t('owedT')}</Heading><OwedFigures /></>;
}
