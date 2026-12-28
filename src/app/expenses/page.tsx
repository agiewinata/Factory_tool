'use client';

// What the mills spent in the last 30 days: the total, a bar per kind, a form to add one, and the list.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import { addExpense, today } from '@/lib/saves';
import type { Expense } from '@/lib/types';
import { Field, HowPick, MillPick, Pick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import { Bar } from '@/components/ui/motion';
import { HideButton, Waiting, millPrefix } from '@/components/ui/Row';
import Page from '@/components/ui/Page';

const MOST_ROWS = 100;

export default function ExpensesPage() {
  const { V, t, f } = useApp();
  const x = V.exp;
  const usesRealCosts = V.snaps.some((s) => s.terms.procReal);
  return (
    <Page name="expenses">
      <div className="duo owed">
        <div><span className="lab">{t('exp30')}</span><b>{f.jt(x.total)}</b><small className="lab">{t('nRec')(x.rows.length)}</small></div>
        <div><span className="lab">{t('expPerKg')}</span><b>{f.rp(x.perKg)}</b><small className="lab">{t('expPerKgS')}</small></div>
      </div>
      <p className="lab" style={{ margin: '10px 0 0' }}>{usesRealCosts ? t('expRealOn') : t('expRealOff')}</p>
      <KindBars />
      <ExpenseForm />
      <Heading>{t('exp30L')}</Heading>
      {x.rows.length ? x.rows.slice(0, MOST_ROWS).map((r) => <ExpenseRow key={r.id} r={r} />) : <Empty>{t('expNone')}</Empty>}
    </Page>
  );
}

/** One bar per kind of expense, compared with the biggest. */
function KindBars() {
  const { V, t, f } = useApp();
  const { byKind } = V.exp;
  const kinds = M.EXPENSE_KINDS.filter((k) => byKind[k] > 0);
  if (!kinds.length) return null;
  const biggest = Math.max(...kinds.map((k) => byKind[k]));
  return (
    <div className="bars" style={{ marginTop: 14 }}>
      {kinds.map((k) => (
        <div key={k} className="b">
          <span>{t('expKinds')[k]}</span>
          <div className="ruler"><span className="base" /><Bar as="span" className="fill" w={(byKind[k] / biggest) * 100} /></div>
          <b>{f.jt(byKind[k])}</b>
        </div>
      ))}
    </div>
  );
}

function ExpenseForm() {
  const { V, t } = useApp();
  const mills = V.millsWhere('expensesAdd');
  if (!mills.length) return null;
  return (
    <>
      <Heading>{t('expAdd')}</Heading>
      <SaveForm name="expense" plain onSave={addExpense}>
        <MillPick mills={mills} />
        <Pick name="kind" label={t('expKind')} options={M.EXPENSE_KINDS.map((k) => [k, t('expKinds')[k]] as const)} />
        <Field name="amount_rp" label={t('amountRp')} type="number" required min={1} max={100000000000} />
        <Field name="spent_on" label={t('dateL')} type="date" required max={today()} value={today()} />
        <HowPick />
        <Field name="note" label={t('note')} maxLength={200} />
        <button className="pill k" type="submit">{t('save')}</button>
      </SaveForm>
    </>
  );
}

function ExpenseRow({ r }: { r: Expense }) {
  const { V, t, f } = useApp();
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{t('expKinds')[r.kind] || r.kind}</div>
        <div className="s">{millPrefix(V, r.mill_id)}{f.dateShort(String(r.spent_on).slice(0, 10))}{r.how === 'transfer' ? ` · ${t('hows').transfer}` : ''}{r.note ? ` · ${r.note}` : ''}<Waiting r={r} /></div>
      </div>
      <div className="r">{f.rp(Number(r.amount_rp))}</div>
      {!r._pending && V.canAt(r.mill_id, 'hide') && <HideButton table="expenses" id={r.id} />}
    </div>
  );
}
