'use client';

// The first page on a computer: today at all mills together.
import { goWeb } from '@/lib/actions';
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
import { Heading, WebBar } from '../ui/Layout';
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
      <WebBar>{t('overview')}</WebBar>
      <PendingBar />
      <div><PriceTicker /></div>
      <div className="wh">
        <div><h1>{t('hello')('')}</h1><p>{f.dateLong(V.day)}. {t('millsN')(running, V.snaps.length)}</p></div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ReportButton />
          {calc && <button className="pill k" data-wv="margin" onClick={() => goWeb('margin')}>{t('decide')} <span style={{ opacity: 0.7 }}>{calc.v}</span></button>}
        </div>
      </div>
      <TopNumbers calc={calc} />
      <div className="wg"><MainColumn /><SideColumn /></div>
    </>
  );
}

const sum = (snaps: MillSnapshot[], of: (s: MillSnapshot) => number) => snaps.reduce((a, s) => a + of(s), 0);

/** The big numbers in a row: rice, profit, paddy bought, and the price where buying stops paying. */
function TopNumbers({ calc }: { calc: ReturnType<typeof calcOut> | null }) {
  const { S, V, t, f } = useApp();
  const { snaps } = V;
  // No profit to show while a mill still misses a price.
  const profit = snaps.some((s) => s.profitToday == null) ? null : sum(snaps, (s) => s.profitToday ?? 0);
  return (
    <div className="kpis">
      <div><span className="lab">{t('riceToday')}</span><Roll id="w-r" text={f.tn(sum(snaps, (s) => s.riceKg))} /><small>{t('of')} {f.fmt(sum(snaps, (s) => s.cap), 0)} t {t('cap').toLowerCase()}</small></div>
      {V.money && <div><span className="lab">{t('profit')}</span><Roll id="w-p" className={(profit ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(profit)} /><small>{t('afterCost')}</small></div>}
      <div><span className="lab">{t('paddyIn')}</span><Roll id="w-i" text={f.tn(sum(snaps, (s) => s.paddyInKg))} /><small>{t('kpiFarmers')(sum(snaps, (s) => s.farmersToday))}</small></div>
      {calc && S.calc && <div><span className="lab">{t('be')}, {calc.s.name}</span><b>{f.rp(calc.b)}</b><small>{t('paddyNow')} {f.rp(S.calc.paddy)}</small></div>}
    </div>
  );
}

/** The wide column: the mills, the gate and the weather, the charts, and the stock. */
function MainColumn() {
  const { V, t } = useApp();
  const { snaps } = V;
  const inStock = (item: keyof StockByItem) => sum(snaps, (s) => s.stock[item]);
  return (
    <div>
      <Heading top={0} extra={<span className="lab">{t('clickRow')}</span>}>{t('all')}</Heading>
      <MillTable />
      <div className="e-2" style={{ marginTop: 40 }}>
        {(V.canSee('buy') || V.money) && <div><Heading top={0}>{t('atGate')}</Heading><Gate /></div>}
        <div><Heading top={0}>{t('weather')}</Heading><Weather /></div>
      </div>
      {V.money && <><Heading>{t('week')}</Heading><WeekChart pre="ww" /></>}
      <div className="e-2">
        {V.money && <div><Heading>{t('cal')}</Heading><ProfitCalendar /></div>}
        <div><Heading>{t('price30')}</Heading><PriceChart /></div>
      </div>
      {snaps.length > 1 && V.money && <><Heading>{t('compare')}</Heading><Compare /></>}
      {V.canSee('stock') && (
        <>
          <Heading>{t('stockAll')}</Heading>
          <StockBars stock={{ paddy: inStock('paddy'), rice: inStock('rice'), broken: inStock('broken'), bran: inStock('bran'), husk: inStock('husk') }} />
        </>
      )}
    </div>
  );
}

/** The narrow column: alerts, what happened today, money owed, tax, and the best farmers. */
function SideColumn() {
  const { V, t } = useApp();
  return (
    <div>
      <Heading top={0} extra={<button data-wv="alerts" onClick={() => goWeb('alerts')}>{t('every')}</button>}>{t('aTitle')}</Heading>
      <div className="alist"><AlertList /></div>
      <Heading>{t('today')}</Heading>
      <Timeline />
      <OwedSummary />
      {V.tax && V.money && <><Heading>{t('tax')}</Heading><TaxSummary /></>}
      {V.canSee('stock') && <><Heading>{t('farmers')}</Heading><BestFarmers /></>}
    </div>
  );
}
