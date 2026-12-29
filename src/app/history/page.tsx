'use client';

// History: every purchase, milling run or sale of a period or a whole year, with totals and an Excel download. A wrong one is put right from here.
import * as M from '@/lib/model';
import type { Purchase } from '@/lib/types';
import { set, useApp } from '@/lib/store';
import { openSheet } from '@/lib/actions';
import { excel, historyOf, yearOf, type ReceiptRecord } from '@/lib/files';
import { useYear } from '@/lib/older';
import { Empty, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Waiting } from '@/components/ui/Row';
import { YearPick } from '@/components/shared/YearPick';
import { PhotoButton } from '@/components/shared/PhotoButton';
import { PrintButton, WaButton } from '@/components/shared/Receipts';

const MOST_ROWS = 200;
const TABS_STYLE = { marginTop: 10, flexWrap: 'wrap' } as const;
const ROWS = { buys: BuyRow, runs: RunRow, sales: SaleRow };

export default function HistoryPage() {
  const app = useApp();
  const { S, V, t } = app, whole = S.hist.period === 'year', year = yearOf(S.hist.year, V);
  const h = historyOf(app);
  const { ready, failed } = useYear(h.kind, whole ? year : 0);
  const pick = (choice: Partial<typeof S.hist>) => set({ hist: { ...S.hist, ...choice } });

  const kindNames = { buys: t('hBuys'), runs: t('hRuns'), sales: t('hSales') };
  const periods = [['week', t('pWeek')], ['month', t('pMonth')], ['lastMonth', t('pLastMonth')], ['30', t('p30')], ['90', t('p90')], ['year', t('pYear')]] as const;
  const Row = ROWS[h.kind];
  const shown = h.rows.slice(0, MOST_ROWS);

  return (
    <Page name="history">
      <Tabs attr="hkind" items={h.kinds.map((k) => [k, kindNames[k]] as const)} value={h.kind} onPick={(kind) => pick({ kind })} style={TABS_STYLE} />
      <Tabs attr="hper" items={periods} value={S.hist.period} onPick={(period) => pick({ period })} className="seg tight" style={{ marginTop: 10 }} />
      {whole && <YearPick year={year} onPick={(next) => pick({ year: next })} />}
      <Totals h={h} />
      <button className="pill k" data-xlsx style={{ width: '100%', margin: '6px 0 10px' }} disabled={!h.rows.length} onClick={() => excel((x) => x.downloadHistory())}>{t('download')}</button>
      {shown.length ? shown.map((r) => <Row key={r.id} r={r} />) : <Empty>{t(ready ? 'hNone' : failed ? 'calNoSignal' : 'loading')}</Empty>}
      {h.rows.length > shown.length && <Empty pad={10}>{t('hMore')(h.rows.length - shown.length)}</Empty>}
    </Page>
  );
}

/** The dates with the number of records, the weight, and the money (or the yield for milling). */
function Totals({ h }: { h: ReturnType<typeof historyOf> }) {
  const { t, f } = useApp();
  const runs = h.kind === 'runs';
  return (
    <div className="htot">
      <div><span className="lab">{f.dateShort(h.from)} – {f.dateShort(h.to)}</span><b>{t('recordsN')(h.total.count)}</b></div>
      <div><span className="lab">{runs ? t('riceT') : t('weightL')}</span><b>{f.tn(h.total.kg)}</b></div>
      <div><span className="lab">{runs ? t('yield') : t('total')}</span><b>{runs ? f.pct(h.total.yield) : f.jt(h.total.rp)}</b></div>
    </div>
  );
}

/** Sent this much later than it was written: the phone had no signal, and the page says so. */
const LATE = 3600_000;
/** "24 Des 14.05", and when it was sent if that was much later. A record that was put right keeps the old time, so there it says nothing. */
function useWhen(r: M.HistoryRow) {
  const { t, f } = useApp();
  const late = r.sent_at && !r.replaces && Date.parse(r.sent_at) - Date.parse(r.created_at) > LATE;
  return `${f.dateShort(r.day)} ${M.clock(r.created_at)}${late ? ` (${t('sentLater')(f.when(r.sent_at!))})` : ''}`;
}

const FLOWS = { buys: 'buy', runs: 'mill', sales: 'sell' } as const;
/** Opens a wrong record again, to put it right or delete it. For the owner and managers. */
function FixButton({ kind, r }: { kind: M.HistoryKind; r: M.HistoryRow }) {
  const { V, t } = useApp();
  if (r._pending || !V.canSee('hide')) return null;
  return <button className="swap" data-fix={r.id} aria-label={`${t('fix')}: ${r.who || t('items').rice}`} onClick={() => openSheet({ kind: 'flow', flow: FLOWS[kind], wrong: r })}>{t('fix')}</button>;
}

/** "Rp7.500/kg · Lunas" under the total. */
function PriceAndPaid({ r }: { r: M.HistoryRow }) {
  const { t, f } = useApp();
  return <small className={r.paid ? 'pos' : ''}>{f.rp(r.price_per_kg)}/kg · {!r.paid ? t('unpaidL') : r.paid_how === 'transfer' ? t('paidTransfer') : t('paidL')}</small>;
}

function BuyRow({ r }: { r: M.HistoryRow }) {
  const { f } = useApp();
  const when = useWhen(r);
  const receipt = r as ReceiptRecord;
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{r.who || '–'}</div>
        <div className="s">{when} · {f.fmt(r.net_kg)} kg · {f.pct(r.moisture_pct)}<Waiting r={r} /><FixButton kind="buys" r={r} /></div>
      </div>
      <div className="r">{f.rp(r.total)}<PriceAndPaid r={r} /></div>
      <PhotoButton r={r as Partial<Purchase>} />
      <WaButton kind="buy" r={receipt} />
      <PrintButton kind="buy" r={receipt} />
    </div>
  );
}

function RunRow({ r }: { r: M.HistoryRow }) {
  const { t, f } = useApp();
  const when = useWhen(r);
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{f.fmt(r.rice_kg)} kg {t('items').rice.toLowerCase()}</div>
        <div className="s">{when}{r.who ? ` · ${r.who}` : ''} · {f.fmt(r.paddy_kg)} kg {t('items').paddy.toLowerCase()}<Waiting r={r} /><FixButton kind="runs" r={r} /></div>
      </div>
      <div className="r">{f.pct(r.yield)}<small>{t('yield')}</small></div>
    </div>
  );
}

function SaleRow({ r }: { r: M.HistoryRow }) {
  const { V, t, f } = useApp();
  const when = useWhen(r);
  const receipt = r as ReceiptRecord;
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{r.who || '–'}</div>
        <div className="s">{when} · {f.fmt(r.kg)} kg {t('items')[r.item || 'rice'].toLowerCase()}<Waiting r={r} /><FixButton kind="sales" r={r} /></div>
      </div>
      <div className="r">{V.canSee('money') && f.rp(r.total)}<PriceAndPaid r={r} /></div>
      <WaButton kind="sell" r={receipt} />
      <PrintButton kind="sell" r={receipt} />
    </div>
  );
}
