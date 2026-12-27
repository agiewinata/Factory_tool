'use client';

// Every purchase, milling result or sale of a period: search in them, their totals, and an Excel download.
import { MonthPick, OldMonth } from '@/components/shared/MonthPick';
import { RecordList } from '@/components/shared/Records';
import Icon from '@/components/ui/Icon';
import { Empty, Facts, Section, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { downloadHistory, historyOf } from '@/lib/files';
import { useMonth } from '@/lib/months';
import { set, useApp } from '@/lib/store';

const TABLES = { buys: 'paddy_purchases', runs: 'milling_runs', sales: 'sales' } as const;
const PERIODS = ['week', 'month', 'lastMonth', '90'] as const;

export default function HistoryPage() {
  const app = useApp(), { S, V, t, f } = app, { period, month, find } = S.hist;
  const h = historyOf(app), runs = h.kind === 'runs', old = useMonth(h.kind, month);
  const pick = (choice: Partial<typeof S.hist>) => set({ hist: { ...S.hist, ...choice } });
  const list = h.rows.length ? <RecordList key={`${h.kind}|${period}|${month}|${h.mill}`} table={TABLES[h.kind]} rows={h.rows} step={40} /> : <Empty>{find ? t('findNone')(find) : t('hNone')}</Empty>;
  return (
    <Page name="history">
      <div className="stack">
        <Tabs attr="hkind" items={h.kinds.map((k) => [k, t('histKinds')[k]] as const)} value={h.kind} onPick={(kind) => pick({ kind })} />
        <Tabs attr="hper" label={t('periodL')} items={PERIODS.map((k) => [k, t('periods')[k]] as const)} value={month ? '' : period as string} onPick={(key) => pick({ period: key as typeof period, month: '' })} />
        <MonthPick value={month} onPick={(m) => pick({ month: m })} usual={t('monthNone')} />
        {V.snaps.length > 1 && <Tabs attr="hmill" label={t('mills')} items={[['all', t('allMills')], ...V.snaps.map((s) => [s.id, s.name] as const)]} value={h.mill} onPick={(mill) => pick({ mill })} />}
        <label className="search"><Icon name="search" /><input data-hfind type="search" aria-label={t('findRecord')} placeholder={t('findRecord')} value={find} onChange={(e) => pick({ find: e.target.value })} /></label>
      </div>
      <Section title={`${f.dateShort(h.from)} – ${f.dateShort(h.to)}`} action={h.rows.length > 0 && <button className="link" data-xlsx onClick={downloadHistory}><Icon name="backup" />{t('download')}</button>}>
        <Facts rows={[
          { label: t('recordsL'), value: h.total.count },
          { label: runs ? t('riceKg') : t('weightL'), value: f.kg(h.total.kg) },
          runs ? { label: t('yield'), value: f.pct(h.total.yield) } : { label: t('total'), value: f.jt(h.total.rp) },
        ]} />
      </Section>
      <div className="sec">{month ? <OldMonth rows={old}>{() => list}</OldMonth> : list}</div>
    </Page>
  );
}
