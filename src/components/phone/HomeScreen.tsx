'use client';

// The first screen on the phone: today at the open mill, from top to bottom.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import BestFarmers from '../shared/BestFarmers';
import { calcOut } from '../shared/Calculator';
import Gate from '../shared/Gate';
import { MillName } from '../shared/MillPicker';
import { StockOf } from '../shared/MillParts';
import OwedSummary from '../shared/OwedSummary';
import PriceChart from '../shared/PriceChart';
import PriceTicker from '../shared/PriceTicker';
import ProfitCalendar from '../shared/ProfitCalendar';
import { ReportButton } from '../shared/Receipts';
import TaxSummary from '../shared/TaxSummary';
import Timeline from '../shared/Timeline';
import Weather from '../shared/Weather';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import { Heading } from '../ui/Layout';
import PageLink from '../ui/PageLink';
import { PendingBar } from '../ui/Row';
import { Roll, useGrown } from '../ui/motion';
import MillCard from './MillCard';

export default function HomeScreen() {
  const { V, t, f } = useApp(), { snap: s } = V;
  return (
    <>
      <div className="ptop"><span className="d">{f.dateLong(V.day)}</span><LangSwitch label /></div>
      <PendingBar />
      <PriceTicker />
      <h1 className="ttl" style={{ marginTop: 18 }}><MillName /></h1>
      <MillCard />
      <div className="duo">
        {V.money && <div><span className="lab">{t('profit')}</span><Roll id="ph-p" className={(s.profitToday ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(s.profitToday)} /></div>}
        {V.canSee('buysSee') && <div><span className="lab">{t('paddyIn')}</span><Roll id="ph-i" text={f.tn(s.paddyInKg)} /></div>}
      </div>
      <FirstAlert />
      <BuyOrWait />

      {V.canSee('buysSee') && <><Heading>{t('atGate')}</Heading><Gate /></>}
      <Heading>{t('weather')}</Heading><Weather />
      {V.money && <><Heading>{t('cal')}</Heading><ProfitCalendar mills={[V.mill]} /></>}
      <Heading>{t('price30')}</Heading><PriceChart />
      <Heading>{t('today')}</Heading><Timeline />
      <OwedSummary />
      <StockOf s={s} />
      {V.canSee('stock') && <><Heading>{t('farmers')}</Heading><BestFarmers /></>}
      {!V.many && V.tax && V.money && <><Heading>{t('tax')}</Heading><TaxSummary /></>}
      {V.canSee('report') && <div style={{ margin: '22px 0 0' }}><ReportButton /></div>}
      <div style={{ height: 24 }} />
    </>
  );
}

/** The most urgent alert, and how many more there are. */
function FirstAlert() {
  const { V, t, f, isId } = useApp();
  const a = V.alerts[0];
  if (!a) return null;
  const words: Record<string, (a: M.Alert, fmt: typeof f) => [string, string]> = a.sig ? t('sig') : t('al');
  const more = V.alerts.length - 1;
  return (
    <PageLink to="alerts" className="alert">
      <span className="ab" style={{ background: `var(--${a.level})` }} />
      <p>{words[a.kind](a, f)[0]}<small>{more > 0 && (isId ? `dan ${more} hal lain` : `and ${more} more`)}</small></p>
      <Icon name="chev" className="ico " />
    </PageLink>
  );
}

/** "Buy paddy?": the answer of the calculator, with today's price on a scale from Rp6.000 to Rp9.500. */
function BuyOrWait() {
  const app = useApp();
  const { S, V, t, f, isId } = app;
  const grown = useGrown();
  if (!V.money || !S.calc) return null;
  const o = calcOut(app);
  const at = (price: number) => `${Math.min(97, Math.max(3, ((price - 6000) / (9500 - 6000)) * 100))}%`;
  const { paddy } = S.calc, hpp = V.mill.hpp_per_kg;
  return (
    <>
      <Heading extra={<PageLink to="margin">{t('open')}</PageLink>}>{t('decide')}</Heading>
      <PageLink to="margin" className="decide">
        <div className="v"><b className={o.cls}>{o.v}</b></div>
        <p>{isId ? `Gabah ${f.rp(paddy)}, titik impas ${f.rp(o.b)}.` : `Paddy ${f.rp(paddy)}, break-even ${f.rp(o.b)}.`}</p>
        <div className="scale">
          <span className="tk" /><span className="base" />
          {hpp ? <span className="hp" style={{ left: at(hpp) }}><span>{t('hpp')}</span></span> : null}
          <span className="be" style={{ left: at(o.b) }}><span>{t('be')}</span></span>
          <span className="mk" style={{ left: grown ? at(paddy) : '3%' }} />
        </div>
      </PageLink>
    </>
  );
}
