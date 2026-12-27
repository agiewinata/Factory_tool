'use client';

// What the mills spent in the last 30 days: the total, a bar for each kind, and the list.
import type { CSSProperties } from 'react';
import { RecordList } from '@/components/shared/Records';
import { Empty, Hint, Lead, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';

export default function ExpensesPage() {
  const { V, t, f } = useApp();
  const x = V.exp, real = V.snaps.find((s) => s.terms.procReal);
  const costs = V.snaps[0]?.terms;
  return (
    <Page name="expenses" actions={V.canSee('expensesAdd') && <button className="btn k" data-form-open="expense" onClick={() => openForm('expense')}>{t('addKinds').expense[0]}</button>}>
      <Lead label={t('exp30L')} value={f.jt(x.total)} note={x.perKg ? t('perRice')(f.rp(x.perKg)) : undefined} />
      <KindBars />
      {costs && <Hint>{real ? t('costReal')(f.rp(real.terms.proc)) : t('costTyped')(f.rp(costs.proc), costs.costDays)}</Hint>}
      <Section title={t('expList')}>{x.rows.length ? <RecordList table="expenses" rows={x.rows} /> : <Empty>{t('expNone')}</Empty>}</Section>
    </Page>
  );
}

/** One bar per kind of expense, compared with the biggest. */
function KindBars() {
  const { V, t, f } = useApp(), { byKind } = V.exp;
  const kinds = M.EXPENSE_KINDS.filter((k) => byKind[k] > 0).sort((a, b) => byKind[b] - byKind[a]);
  const biggest = Math.max(...kinds.map((k) => byKind[k]));
  return <div className="bars">{kinds.map((k) => <div key={k}><p><span>{t('expKinds')[k]}</span><b>{f.jt(byKind[k])}</b></p><i style={{ '--w': `${(byKind[k] / biggest) * 100}%` } as CSSProperties} /></div>)}</div>;
}
