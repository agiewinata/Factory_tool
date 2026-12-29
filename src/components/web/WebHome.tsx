'use client';

// The first page on a computer: today at the open mill. All mills together are on /overview.
import { useApp } from '@/lib/store';
import AlertList from '../shared/AlertList';
import BestFarmers from '../shared/BestFarmers';
import { calcOut } from '../shared/Calculator';
import Gate from '../shared/Gate';
import { StockOf } from '../shared/MillParts';
import OwedSummary from '../shared/OwedSummary';
import PriceChart from '../shared/PriceChart';
import PriceTicker from '../shared/PriceTicker';
import ProfitCalendar from '../shared/ProfitCalendar';
import { ReportButton } from '../shared/Receipts';
import TaxSummary from '../shared/TaxSummary';
import Timeline from '../shared/Timeline';
import Weather from '../shared/Weather';
import { Heading } from '../ui/Layout';
import { WebBar } from '../ui/Page';
import PageLink from '../ui/PageLink';
import { Roll } from '../ui/motion';
import { MillState, PendingBar } from '../ui/Row';

export default function WebHome() {
  const app = useApp();
  const { S, V, t, f } = app;
  const calc = V.money && S.calc ? calcOut(app) : null;
  return (
    <>
      <WebBar name="home" />
      <PendingBar />
      <div><PriceTicker /></div>
      <div className="wh">
        <div>
          <h1>{V.mill.name}</h1>
          <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}><MillState st={V.status} /><span>{f.dateLong(V.day)}</span></p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ReportButton />
          {calc && <PageLink to="margin" className="pill k">{t('decide')} <span style={{ opacity: 0.7 }}>{calc.v}</span></PageLink>}
        </div>
      </div>
      <TopNumbers calc={calc} />
      <Parts />
    </>
  );
}

/** The big numbers: rice, profit, paddy bought, and the price where buying stops paying. */
function TopNumbers({ calc }: { calc: ReturnType<typeof calcOut> | null }) {
  const { S, V, t, f } = useApp(), { snap: s } = V;
  return (
    <div className="kpis">
      <div><span className="lab">{t('riceToday')}</span><Roll id="w-r" text={f.tn(s.riceKg)} /><small>{t('of')} {f.fmt(s.cap, 0)} t {t('cap').toLowerCase()}</small></div>
      {V.money && <div><span className="lab">{t('profit')}</span><Roll id="w-p" className={(s.profitToday ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(s.profitToday)} /><small>{t('afterCost')}</small></div>}
      {V.canSee('buysSee') && <div><span className="lab">{t('paddyIn')}</span><Roll id="w-i" text={f.tn(s.paddyInKg)} /><small>{t('kpiFarmers')(s.farmersToday)}</small></div>}
      {calc && S.calc && <div><span className="lab">{t('be')}</span><b>{f.rp(calc.b)}</b><small>{t('paddyNow')} {f.rp(S.calc.paddy)}</small></div>}
    </div>
  );
}

/** Everything of today below each other, the most urgent first. */
function Parts() {
  const { V, t } = useApp();
  return (
    <div>
      <Heading extra={<PageLink to="alerts">{t('every')}</PageLink>}>{t('pages').alerts[0]}</Heading>
      <div className="alist"><AlertList list={V.alerts.slice(0, 5)} /></div>
      {V.canSee('buysSee') && <><Heading>{t('atGate')}</Heading><Gate /></>}
      <Heading>{t('weather')}</Heading><Weather />
      {V.money && <><Heading>{t('cal')}</Heading><ProfitCalendar mills={[V.mill]} /></>}
      <Heading>{t('today')}</Heading><Timeline />
      <OwedSummary />
      <Heading>{t('price30')}</Heading><PriceChart />
      <StockOf s={V.snap} />
      {!V.many && V.tax && V.money && <><Heading>{t('tax')}</Heading><TaxSummary /></>}
      {V.canSee('stock') && <><Heading>{t('farmers')}</Heading><BestFarmers /></>}
    </div>
  );
}
