'use client';

// The first screen on the phone: today at every mill, from top to bottom.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import { goPhone, openMill } from '@/lib/actions';
import { Heading } from '../ui/Layout';
import Icon from '../ui/Icon';
import LangSwitch from '../ui/Lang';
import { MillState, PendingBar } from '../ui/Row';
import { Roll, useGrown } from '../ui/motion';
import AddMillButton from '../shared/AddMillButton';
import BestFarmers from '../shared/BestFarmers';
import { calcOut } from '../shared/Calculator';
import Compare from '../shared/Compare';
import Gate from '../shared/Gate';
import { Silo } from '../shared/MillParts';
import OwedSummary from '../shared/OwedSummary';
import PriceChart from '../shared/PriceChart';
import PriceTicker from '../shared/PriceTicker';
import ProfitCalendar from '../shared/ProfitCalendar';
import { ReportButton } from '../shared/Receipts';
import TaxSummary from '../shared/TaxSummary';
import Timeline from '../shared/Timeline';
import Weather from '../shared/Weather';
import WeekChart from '../shared/WeekChart';
import MillCards from './MillCards';

const sum = (list: M.MillSnapshot[], pick: (s: M.MillSnapshot) => number) => list.reduce((a, s) => a + pick(s), 0);

export default function HomeScreen() {
  const { V, t, f, isId } = useApp();
  const mills = V.snaps;
  const running = mills.filter((s) => V.status(s) !== 'pause').length;
  // The profit only counts when it is known for every mill.
  const profit = mills.some((s) => s.profitToday == null) ? null : sum(mills, (s) => s.profitToday!);
  return (
    <>
      <div className="ptop"><span className="d">{f.dateLong(V.day)}</span><LangSwitch label /></div>
      <PendingBar />
      <PriceTicker />
      <h1 className="ttl" style={{ marginTop: 18 }}>{t('mills')}</h1>
      <p className="lab" style={{ fontSize: 15.5, marginTop: 2 }}>
        <Roll id="ph-r" text={f.fmt(sum(mills, (s) => s.riceKg) / 1000, 1)} style={{ color: 'var(--ink)', fontWeight: 500 }} /> t {isId ? 'beras hari ini dari' : 'of rice today, of'} {f.fmt(sum(mills, (s) => s.cap), 0)} t
      </p>
      <MillCards />
      <div className="duo">
        {V.money && <div><span className="lab">{t('profit')}</span><Roll id="ph-p" className={(profit ?? 0) >= 0 ? 'pos' : 'neg'} text={f.jt(profit)} /></div>}
        <div><span className="lab">{t('paddyIn')}</span><Roll id="ph-i" text={f.fmt(sum(mills, (s) => s.paddyInKg) / 1000, 1) + ' t'} /></div>
      </div>
      <FirstAlert />

      <Heading extra={<span className="lab">{running} / {mills.length} {isId ? 'jalan' : 'running'}</span>}>{t('mills')}</Heading>
      {mills.map((s, i) => <MillRow key={s.id} s={s} i={i} />)}
      <AddMillButton />
      <BuyOrWait />

      {(V.canSee('buy') || V.money) && <><Heading>{t('atGate')}</Heading><Gate /></>}
      <Heading>{t('weather')}</Heading><Weather />
      <Heading>{t('price30')}</Heading><PriceChart />
      {V.money && <><Heading>{t('week')}</Heading><WeekChart pre="pw" /><Heading>{t('cal')}</Heading><ProfitCalendar /></>}
      <Heading>{t('today')}</Heading><Timeline />
      {V.canSee('stock') && <><Heading>{t('farmers')}</Heading><BestFarmers /></>}
      <OwedSummary />
      {V.canSee('report') && <div style={{ margin: '14px 0 0' }}><ReportButton /></div>}
      {V.tax && V.money && <><Heading>{t('tax')}</Heading><TaxSummary /></>}
      {mills.length > 1 && V.money && <><Heading>{t('compare')}</Heading><Compare /></>}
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
    <button className="alert" data-go="alerts" onClick={() => goPhone('alerts')}>
      <span className="ab" />
      <p>{words[a.kind](a, f)[0]}<small>{more > 0 && (isId ? `dan ${more} hal lain` : `and ${more} more`)}</small></p>
      <Icon name="chev" className="ico " />
    </button>
  );
}

/** One mill in the list: its silo, its state and what it earns per kilo. */
function MillRow({ s, i }: { s: M.MillSnapshot; i: number }) {
  const { V, t, f } = useApp();
  return (
    <button className="row reveal" data-mill={s.id} style={{ animationDelay: `${0.1 + i * 0.07}s` }} onClick={() => openMill(s.id)}>
      <Silo s={s} />
      <div className="main">
        <div className="t">{s.name}</div>
        <div className="s"><span className="nw"><MillState st={V.status(s)} /></span><span className="nw">· {f.tn(s.riceKg)} {t('of')} {f.fmt(s.cap, 0)} t</span></div>
      </div>
      {V.money && <div className={`r ${s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'}`}>{f.sg(s.margin)}<small>{t('perkg')}</small></div>}
      <Icon name="chev" className="ico chev" />
    </button>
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
  const { paddy } = S.calc;
  const hpp = V.mills[0]?.hpp_per_kg;
  const open = () => goPhone('margin');
  return (
    <>
      <Heading extra={<button data-go="margin" onClick={open}>{t('open')}</button>}>{t('decide')}</Heading>
      <button className="decide" data-go="margin" onClick={open}>
        <div className="v"><b className={o.cls}>{o.v}</b><span className="lab">{o.s.name}</span></div>
        <p>{isId ? `Gabah ${f.rp(paddy)}, titik impas ${f.rp(o.b)}.` : `Paddy ${f.rp(paddy)}, break-even ${f.rp(o.b)}.`}</p>
        <div className="scale">
          <span className="tk" /><span className="base" />
          {hpp ? <span className="hp" style={{ left: at(hpp) }}><span>{t('hpp')}</span></span> : null}
          <span className="be" style={{ left: at(o.b) }}><span>{t('be')}</span></span>
          <span className="mk" style={{ left: grown ? at(paddy) : '3%' }} />
        </div>
      </button>
    </>
  );
}
