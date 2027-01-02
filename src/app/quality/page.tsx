'use client';

// The quality of each batch: the ones to measure, and the sheets that were made. /quality?id=... is one sheet, /quality?batch=... measures one.
import { useSearchParams } from 'next/navigation';
import TwoFigures from '@/components/shared/TwoFigures';
import MeasurePage from '@/components/work/MeasurePage';
import SheetPage, { GradePill } from '@/components/work/SheetPage';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { Waiting } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';

const MOST_TODO = 8, MOST_SHEETS = 60, MONTH = 30 * 864e5;

export default function QualityPage() {
  const { data } = useApp(), query = useSearchParams(), all = M.batches(data);
  const sheet = all.find((b) => b.sheet?.id === query.get('id'))?.sheet, batch = all.find((b) => b.id === query.get('batch') && !b.sheet);
  return sheet ? <SheetPage key={sheet.id} sheet={sheet} /> : batch ? <MeasurePage key={batch.id} batch={batch} /> : <AllBatches all={all} />;
}

function AllBatches({ all }: { all: M.Batch[] }) {
  const { V, t, f } = useApp();
  const recent = all.filter((b) => V.now - Date.parse(b.at) < MONTH), todo = all.filter((b) => !b.sheet), sheets = all.flatMap((b) => (b.sheet ? [b.sheet] : [])).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const measured = recent.filter((b) => b.sheet), premium = measured.filter((b) => b.sheet!.grade === 'premium').length;
  return (
    <Page name="quality">
      <TwoFigures figures={[
        { label: t('qMeasured'), value: measured.length, note: t('qMeasuredS')(measured.length, recent.length) },
        { label: t('qPremium'), value: measured.length ? f.pct((premium / measured.length) * 100, 0) : '–', note: t('qPremiumS') },
      ]} />
      {V.canSee('qualityAdd') && (
        <>
          <Heading>{t('qTodo')}</Heading>
          {todo.slice(0, MOST_TODO).map((b) => (
            <PageLink key={b.id} to="quality" query={`?batch=${b.id}`} className="row" data-batch={b.id}>
              <div className="main"><div className="t" style={{ fontSize: 16 }}>{t('qRice')(f.kilos(b.riceKg))}</div><div className="s">{f.when(b.at)}{b.who && ` · ${b.who}`}{b.toll && ` · ${t('qToll')}`}</div></div>
              <span className="pill o sm">{t('qMeasure')}</span>
            </PageLink>
          ))}
          {!todo.length && <Empty>{t('qTodoNone')}</Empty>}
        </>
      )}
      <Heading>{t('qSheets')}</Heading>
      {sheets.slice(0, MOST_SHEETS).map((s) => (
        <PageLink key={s.id} to="quality" query={`?id=${s.id}`} className="row" data-sheet={s.id}>
          <div className="main">
            <div className="t">{s.code ?? f.dateShort(f.dayOf(s.created_at))}</div>
            <div className="s"><GradePill grade={s.grade} /><span>· {f.when(s.created_at)}</span><Waiting r={s} /></div>
          </div>
          <div className="r">{f.kilos(s.riceKg)}<small>{t('measures').broken_pct.replace(' (%)', '').toLowerCase()} {f.pct(Number(s.broken_pct))}</small></div>
          <Icon name="chev" className="ico chev" />
        </PageLink>
      ))}
      {!sheets.length && <Empty>{t('qSheetsNone')}</Empty>}
      <p className="e-note">{t('qHow')}</p>
    </Page>
  );
}
