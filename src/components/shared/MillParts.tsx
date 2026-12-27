'use client';

// The parts of a mill's screen, on the phone and on the web. Each part shows only to people whose role may see it.
import { useApp } from '@/lib/store';
import { clock, dayKey, type MachineState, type MillSnapshot } from '@/lib/model';
import { markServiced } from '@/lib/saves';
import { Empty, Heading } from '../ui/Layout';
import { Bar } from '../ui/motion';

export { Silo, FlowDrawing } from './MillDrawings';
export { STOCK_ITEMS, StockBars, StockOf, TodaysPurchases } from './MillStock';

/** The big numbers of a mill: profit per kg, yield, rice today and rice in store. */
export function MillFigures({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  return (
    <>
      {V.canAt(s.id, 'money') && <div><span className="lab">{t('margin')}</span><b className={s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'}>{f.sg(s.margin)}</b></div>}
      <div><span className="lab">{t('yield')}</span><b>{f.pct(s.yieldToday ?? s.terms.yield)}</b></div>
      <div><span className="lab">{t('riceToday')}</span><b>{f.tn(s.riceKg)}</b></div>
      {V.canAt(s.id, 'stock') && <div><span className="lab">{t('stockRice')}</span><b>{f.tn(s.stock.rice)}</b></div>}
    </>
  );
}

/** Where the money of one kg of rice goes, and what is left. */
export function MoneyPerKg({ s }: { s: MillSnapshot }) {
  const { V, t } = useApp();
  if (!V.canAt(s.id, 'money')) return null;
  return (
    <>
      <Heading top={36}>{t('moneyKg')}</Heading>
      {s.margin == null ? <Empty>{t('noData')}</Empty> : <MoneyRows s={s} margin={s.margin} />}
    </>
  );
}
function MoneyRows({ s, margin }: { s: MillSnapshot; margin: number }) {
  const { t, f } = useApp();
  // A margin exists only when the paddy price, the yield and the selling price are all known.
  const { proc, byp } = s.terms, paddy = s.terms.paddy!, sell = s.terms.sell!;
  const most = sell + byp;
  const [paddyL, procL, bypL, sellL] = t('moneyRows');
  const rows = [
    { name: paddyL, rp: paddy / (s.terms.yield! / 100), color: 'var(--ink)', sign: '−' },
    { name: procL, rp: proc, color: 'var(--ink3)', sign: '−' },
    { name: bypL, rp: byp, color: 'var(--grain)', sign: '+' },
    { name: sellL, rp: sell, color: 'var(--good)', sign: '+' },
  ];
  return (
    <>
      <p className="lab" style={{ marginTop: 8 }}>{t('perKgRice')}</p>
      {rows.map((r, i) => (
        <div key={r.name} className="e-mf">
          <span>{r.name}</span>
          <span className="t"><i style={{ width: `${Math.min(100, (r.rp / most) * 100)}%`, background: r.color, animationDelay: `${i * 0.1}s` }} /></span>
          <b>{r.sign}{f.rp(r.rp)}</b>
        </div>
      ))}
      <div className="e-mf tot">
        <span style={{ fontWeight: 500 }}>{margin >= 0 ? t('profitW') : t('lossW')}</span><span /><b className={margin >= 0 ? 'pos' : 'neg'}>{f.sg(margin)}</b>
      </div>
    </>
  );
}

/** Whole and broken grains of the last milling result that was checked, against their target. */
export function Quality({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  if (!V.canAt(s.id, 'stock')) return null;
  const q = s.quality;
  const rows = q ? [
    { name: t('qHead'), value: q.head_rice_pct, fill: 'a', aim: t('qTarget'), bad: q.head_rice_pct != null && q.head_rice_pct < 80 },
    { name: t('qBroken'), value: q.broken_pct, fill: '', aim: t('qLimit'), bad: q.broken_pct != null && q.broken_pct > 20 },
  ].filter((x) => x.value != null) : [];
  return (
    <>
      <Heading top={36}>{t('quality')}</Heading>
      {!q && <Empty>{t('qNone')}</Empty>}
      {q && rows.map((x) => (
        <div key={x.name} className="mach">
          <div className="top"><span>{x.name}</span><b style={{ fontWeight: 500 }} className={x.bad ? 'neg' : ''}>{f.pct(x.value)}</b></div>
          <div className="ruler" style={{ height: 12, margin: '8px 0 6px' }}><span className="tk" /><span className="base" /><Bar as="span" className={`fill ${x.fill}`} w={Number(x.value)} /></div>
          <small>{`${x.aim} · ${clock(q.created_at)}, ${f.dateShort(dayKey(q.created_at))}`}</small>
        </div>
      ))}
    </>
  );
}

const LOOK = {
  due: { tile: 'b', text: 'neg', word: 'machDue' },
  soon: { tile: 'w', text: 'wrn', word: 'machSoon' },
  ok: { tile: 'on', text: '', word: 'machOk' },
} as const satisfies Record<MachineState['state'], unknown>;

/** The machines of a mill, each with the days since its last service. */
export function Machines({ s }: { s: MillSnapshot }) {
  const { V, t } = useApp();
  if (!s.machines.length) return null;
  const can = V.canAt(s.id, 'service');
  return (
    <>
      <Heading top={36}>{t('machines')}</Heading>
      <div className="e-mt">
        {s.machines.map((m) => {
          const look = LOOK[m.state];
          return (
            <div key={m.id} className={look.tile}>
              <svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="18" /><circle cx="28" cy="28" r="6" /><path d="M28 4v8M28 44v8M4 28h8M44 28h8M11 11l6 6M39 39l6 6M45 11l-6 6M17 39l-6 6" /></svg>
              <span>{m.name}</span>
              <b className={m.state === 'due' ? 'neg' : ''}>{t('machLast')(m.since)}</b>
              <small className={look.text}>{`${t(look.word)} · ${t('machEvery')(m.every)}`}</small>
              {can && m.since > 0 && <button className="swap svc" data-svc={m.id} onClick={() => markServiced(m.id)}>{t('serviced')}</button>}
            </div>
          );
        })}
      </div>
    </>
  );
}
