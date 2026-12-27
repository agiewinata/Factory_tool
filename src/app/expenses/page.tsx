'use client';

// What the mills spent in the last 30 days, or in a month that is picked: the total, a bar for each kind, and the list.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { CostNote } from '@/components/shared/MillParts';
import { MonthPick, OldMonth } from '@/components/shared/MonthPick';
import { RecordList } from '@/components/shared/Records';
import { Empty, Lead, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import * as M from '@/lib/model';
import { useMonth } from '@/lib/months';
import { useApp } from '@/lib/store';
import type { Expense } from '@/lib/types';

export default function ExpensesPage() {
  const { V, data, t } = useApp();
  const [month, setMonth] = useState('');
  const old = useMonth('expenses', month), costs = V.snaps.find((s) => s.terms.procReal) ?? V.snaps[0];
  /** The sums of the picked month, from its own expenses. */
  const ofMonth = (expenses: Expense[]) => { const { from, to } = M.monthDays(month); return M.expenseSummary({ ...data, expenses }, V.millIds, to, M.daysBetween(from, to) + 1); };
  return (
    <Page name="expenses" actions={V.canSee('expensesAdd') && <button className="btn k" data-form-open="expense" onClick={() => openForm('expense')}>{t('addKinds').expense[0]}</button>}>
      <MonthPick value={month} onPick={setMonth} usual={t('exp30L')} label={t('periodL')} />
      {month ? <OldMonth<Expense> rows={old}>{(rows) => <Spent x={ofMonth(rows)} />}</OldMonth> : <Spent x={V.exp} perKg note={costs && <CostNote s={costs} />} />}
    </Page>
  );
}

/** The total, a bar for each kind of expense compared with the biggest, and the list. */
function Spent({ x, perKg, note }: { x: M.ExpenseSummary; perKg?: boolean; note?: ReactNode }) {
  const { t, f } = useApp(), { byKind } = x;
  const kinds = M.EXPENSE_KINDS.filter((k) => byKind[k] > 0).sort((a, b) => byKind[b] - byKind[a]);
  return (
    <>
      <Lead label={`${f.dateShort(x.from)} – ${f.dateShort(x.to)}`} value={f.jt(x.total)} note={perKg && x.perKg ? t('perRice')(f.rp(x.perKg)) : undefined} />
      <div className="bars">{kinds.map((k) => <div key={k}><p><span>{t('expKinds')[k]}</span><b>{f.jt(byKind[k])}</b></p><i style={{ '--w': `${(byKind[k] / byKind[kinds[0]]) * 100}%` } as CSSProperties} /></div>)}</div>
      {note}
      <Section title={t('expList')}>{x.rows.length ? <RecordList key={x.from} table="expenses" rows={x.rows} /> : <Empty>{t('expNone')}</Empty>}</Section>
    </>
  );
}
