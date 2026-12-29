'use client';

// All mills together: what is happening at each of them now, and everything added up. A tap on a mill opens it.
import AlertList from '@/components/shared/AlertList';
import AddMill from '@/components/shared/AddMill';
import Compare from '@/components/shared/Compare';
import { StockBars, STOCK_ITEMS } from '@/components/shared/MillParts';
import MillTable from '@/components/shared/MillTable';
import { OwedFigures } from '@/components/shared/OwedSummary';
import ProfitCalendar from '@/components/shared/ProfitCalendar';
import TaxSummary from '@/components/shared/TaxSummary';
import Timeline from '@/components/shared/Timeline';
import { Heading } from '@/components/ui/Layout';
import { Roll } from '@/components/ui/motion';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { PendingBar } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import type { Item } from '@/lib/types';
import type { View } from '@/lib/view';

const MOST_ALERTS = 5;
const sum = (views: View[], of: (v: View) => number) => views.reduce((a, v) => a + of(v), 0);

export default function OverviewPage() {
  const { S, V, mills, viewOf, t } = useApp();
  const views = mills.map((m) => viewOf(m.id));
  const running = views.filter((v) => v.status !== 'pause').length;
  // Only the mills where this person may see the money, or the stock, count in those totals.
  const money = views.filter((v) => v.money), stock = views.filter((v) => v.canSee('stock'));
  const alerts = M.worstFirst([...new Map(views.flatMap((v) => v.alerts).map((a) => [a.id, a])).values()]);
  const inStock = Object.fromEntries(STOCK_ITEMS.map((item) => [item, sum(stock, (v) => v.snap.stock[item])])) as Record<Item, number>;
  return (
    <Page name="overview" sub={t('millsN')(running, mills.length)}>
      <PendingBar />
      <Totals views={views} money={money} />
      <Heading extra={S.mode === 'web' && <span className="lab">{t('clickRow')}</span>}>{t('mills')}</Heading>
      <MillTable views={views} />
      <AddMill className="choice" />
      {money.length > 0 && <><Heading>{t('cal')}</Heading><ProfitCalendar mills={money.map((v) => v.mill)} /></>}
      <Heading>{t('pages').alerts[0]}</Heading>
      <div className={S.mode === 'web' ? 'alist' : undefined}><AlertList list={alerts.slice(0, MOST_ALERTS)} named />{alerts.length > MOST_ALERTS && <p className="lab" style={{ padding: '12px 0' }}>{t('andMore')(alerts.length - MOST_ALERTS)}</p>}</div>
      {money.length > 1 && <><Heading>{t('compare')}</Heading><Compare views={money} /></>}
      {stock.length > 0 && <><Heading>{t('stockAll')}</Heading><StockBars stock={inStock} /></>}
      {money.length > 0 && <><Heading>{t('owedT')}</Heading><OwedFigures views={money} /></>}
      <Heading>{t('today')}</Heading><Timeline rows={M.timeline(S.data!, mills, V.now)} named />
      {V.tax && money.length > 0 && <><Heading extra={<PageLink to="tax">{t('view')}</PageLink>}>{t('tax')}</Heading><TaxSummary /></>}
    </Page>
  );
}

/** Today at all mills together. */
function Totals({ views, money }: { views: View[]; money: View[] }) {
  const { t, f } = useApp();
  const buying = views.filter((v) => v.canSee('buysSee'));
  // No profit to show while a mill still misses a price.
  const profit = money.some((v) => v.snap.profitToday == null) ? null : sum(money, (v) => v.snap.profitToday ?? 0);
  return (
    <div className="htot">
      <div><span className="lab">{t('riceToday')}</span><Roll id="all-r" text={f.tn(sum(views, (v) => v.snap.riceKg))} /></div>
      {money.length > 0 && <div><span className="lab">{t('profit')}</span><Roll id="all-p" className={(profit ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(profit)} /></div>}
      {buying.length > 0 && <div><span className="lab">{t('paddyIn')}</span><Roll id="all-i" text={f.tn(sum(buying, (v) => v.snap.paddyInKg))} /></div>}
    </div>
  );
}
