'use client';

// One farmer: the totals, the last purchases, their details to put right, and a button to write to them.
import { waLink } from '@/lib/receipt';
import * as M from '@/lib/model';
import { saveFarmer } from '@/lib/saves-desk';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';
import { Empty, Heading } from '../ui/Layout';
import Page from '../ui/Page';
import PageLink from '../ui/PageLink';
import { Waiting } from '../ui/Row';
import FarmerForm from './FarmerForm';
import { PhotoButton } from './PhotoButton';

const MOST_ROWS = 30;

export default function FarmerPage({ r }: { r: M.FarmerRow }) {
  const { V, data, t, f } = useApp();
  // The last 90 days, and older ones that are not paid yet.
  const bought = [...new Map([...data.buys, ...(data.owedBuys ?? [])].filter((b) => b.farmer_id === r.id && !b.deleted_at).map((b) => [b.id, b])).values()]
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, MOST_ROWS);
  const figures: [string, string, string?][] = [
    [t('farmerSold'), f.tn(r.soldKg)],
    ...(V.money ? [[t('farmerWorth'), f.jt(r.soldRp)], [t('farmerToPay'), f.jt(r.toPay), r.toPay ? 'neg' : '']] as [string, string, string?][] : []),
    ...(V.canSee('advancesSee') ? [[t('advLeftL'), f.jt(r.owes), r.owes ? 'wrn' : '']] as [string, string, string?][] : []),
  ];
  return (
    <Page name="farmers" title={r.name} sub={[r.village, r.phone].filter(Boolean).join(' · ') || t('farmerNoDetails')}>
      <div className="lines" style={{ marginTop: 14, borderTop: '1px solid var(--ink)' }}>
        {figures.map(([name, value, color]) => <div key={name}><span>{name}</span><b className={color}>{value}</b></div>)}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
        {r.phone && <a className="pill o" href={waLink(r.phone, '')} target="_blank" rel="noopener"><Icon name="wa" />{t('farmerWrite')}</a>}
        {V.money && r.toPay > 0 && <PageLink to="payments" className="pill o">{t('pages').payments[0]}</PageLink>}
        {V.canSee('advancesSee') && r.owes > 0 && <PageLink to="advances" className="pill o">{t('okAdv')}</PageLink>}
      </div>
      <Heading>{t('farmerBuys')}</Heading>
      {bought.map((b) => (
        <div key={b.id} className="row">
          <div className="main">
            <div className="t" style={{ fontSize: 16 }}>{f.fmt(Number(b.net_kg))} kg</div>
            <div className="s">{f.when(b.created_at)} · {f.pct(Number(b.moisture_pct))}{b.weighed === 'scale' && ` · ${t('weighedScale')}`}<Waiting r={b} /></div>
          </div>
          <div className="r">{f.rp(Number(b.total_rp ?? 0))}<small className={b.paid ? 'pos' : ''}>{f.rp(Number(b.price_per_kg))}/kg · {b.paid ? t('paidL') : t('unpaidL')}</small></div>
          <PhotoButton r={b} />
        </div>
      ))}
      {!bought.length && <Empty>{t('farmerNoBuys')}</Empty>}
      {V.canSee('farmersEdit') && !r._pending && <><Heading>{t('farmerEdit')}</Heading><FarmerForm key={r.updated_at} r={r} onSave={(v) => saveFarmer(r.id, v)} /></>}
    </Page>
  );
}
