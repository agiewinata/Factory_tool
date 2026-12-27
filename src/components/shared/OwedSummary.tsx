'use client';

// Money that is not paid yet: to farmers, and from buyers.
import { useApp } from '@/lib/store';
import { goPhone, goWeb } from '@/lib/actions';
import { Heading } from '../ui/Layout';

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

/** The same with a heading and a button to the payments screen. */
export default function OwedSummary() {
  const { S, V, t } = useApp();
  if (!V.owed) return null;
  const view = S.mode === 'phone'
    ? <button data-go="money" onClick={() => goPhone('money')}>{t('view')}</button>
    : <button data-wv="money" onClick={() => goWeb('money')}>{t('view')}</button>;
  return <><Heading extra={view}>{t('owedT')}</Heading><OwedFigures /></>;
}
