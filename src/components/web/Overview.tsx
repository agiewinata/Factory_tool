'use client';

// The first page on a computer: today at all mills together.
import { useApp } from '@/lib/store';
import type { MillSnapshot, StockByItem } from '@/lib/model';
import AlertList from '../shared/AlertList';
import BestFarmers from '../shared/BestFarmers';
import { calcOut } from '../shared/Calculator';
import Compare from '../shared/Compare';
import Gate from '../shared/Gate';
import { StockBars } from '../shared/MillParts';
import OwedSummary from '../shared/OwedSummary';
import PriceChart from '../shared/PriceChart';
import PriceTicker from '../shared/PriceTicker';
import ProfitCalendar from '../shared/ProfitCalendar';
import { ReportButton } from '../shared/Receipts';
import TaxSummary from '../shared/TaxSummary';
import Timeline from '../shared/Timeline';
import Weather from '../shared/Weather';
import WeekChart from '../shared/WeekChart';
import { Heading } from '../ui/Layout';
import { WebBar } from '../ui/Page';
import PageLink from '../ui/PageLink';
import { Roll } from '../ui/motion';
import { PendingBar } from '../ui/Row';
import MillTable from './MillTable';

export default function Overview() {
  const app = useApp();
  const { S, V, t, f } = app;
  const calc = V.money && S.calc ? calcOut(app) : null;
  const running = V.snaps.filter((s) => V.status(s) !== 'pause').length;
  return (
    <>
      <WebBar name="home" />
      <PendingBar />
      <div><PriceTicker /></div>
      <div className="wh">
        <div><h1>{t('hello')('')}</h1><p>{f.dateLong(V.day)}. {t('millsN')(running, V.snaps.length)}</p></div>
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

const sum = (snaps: MillSnapshot[], of: (s: MillSnapshot) => number) => snaps.reduce((a, s) => a + of(s), 0);

/** The big numbers: rice, profit, paddy bought, and the price where buying stops paying. */
function TopNumbers({ calc }: { calc: ReturnType<typeof calcOut> | null }) {
  const { S, V, t, f } = useApp();
  const { snaps } = V;
  // No profit to show while a mill still misses a price.
  const profit = snaps.some((s) => s.profitToday == null) ? null : sum(snaps, (s) => s.profitToday ?? 0);
  return (
    <div className="kpis">
      <div><span className="lab">{t('riceToday')}</span><Roll id="w-r" text={f.tn(sum(snaps, (s) => s.riceKg))} /><small>{t('of')} {f.fmt(sum(snaps, (s) => s.cap), 0)} t {t('cap').toLowerCase()}</small></div>
      {V.money && <div><span className="lab">{t('profit')}</span><Roll id="w-p" className={(profit ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(profit)} /><small>{t('afterCost')}</small></div>}
      {V.canSee('buysSee') && <div><span className="lab">{t('paddyIn')}</span><Roll id="w-i" text={f.tn(sum(snaps, (s) => s.paddyInKg))} /><small>{t('kpiFarmers')(sum(snaps, (s) => s.farmersToday))}</small></div>}
      {calc && S.calc && <div><span className="lab">{t('be')}, {calc.s.name}</span><b>{f.rp(calc.b)}</b><small>{t('paddyNow')} {f.rp(S.calc.paddy)}</small></div>}
    </div>
  );
}

/** Everything of today below each other, the most urgent first. */
function Parts() {
  const { V, t } = useApp();
  const { snaps } = V;
  const inStock = (item: keyof StockByItem) => sum(snaps, (s) => s.stock[item]);
  return (
    <div>
      <Heading extra={<PageLink to="alerts">{t('every')}</PageLink>}>{t('pages').alerts[0]}</Heading>
      <div className="alist"><AlertList /></div>
      <Heading extra={<span className="lab">{t('clickRow')}</span>}>{t('all')}</Heading>
      <MillTable />
      {V.canSee('buysSee') && <><Heading>{t('atGate')}</Heading><Gate /></>}
      <Heading>{t('weather')}</Heading><Weather />
      <Heading>{t('today')}</Heading><Timeline />
      <OwedSummary />
      {V.money && <><Heading>{t('week')}</Heading><WeekChart pre="ww" /><Heading>{t('cal')}</Heading><ProfitCalendar /></>}
      <Heading>{t('price30')}</Heading><PriceChart />
      {snaps.length > 1 && V.money && <><Heading>{t('compare')}</Heading><Compare /></>}
      {V.canSee('stock') && (
        <>
          <Heading>{t('stockAll')}</Heading>
          <StockBars stock={{ paddy: inStock('paddy'), rice: inStock('rice'), broken: inStock('broken'), bran: inStock('bran'), husk: inStock('husk') }} />
        </>
      )}
      {V.tax && V.money && <><Heading>{t('tax')}</Heading><TaxSummary /></>}
      {V.canSee('stock') && <><Heading>{t('farmers')}</Heading><BestFarmers /></>}
    </div>
  );
}
