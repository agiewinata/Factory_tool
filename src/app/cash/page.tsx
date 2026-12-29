'use client';

// Cash: count the money in the cash box and see whether it matches what the records say.
import { useApp } from '@/lib/store';
import { countCash } from '@/lib/saves';
import type { CashRow } from '@/lib/model';
import type { CashPart, Id } from '@/lib/types';
import { Field, MillPick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import { HideButton, millPrefix, Waiting } from '@/components/ui/Row';
import Page from '@/components/ui/Page';
import TwoFigures from '@/components/shared/TwoFigures';

/** A difference up to this many rupiah counts as right: small change. */
const SMALL = 10000;

export default function CashPage() {
  const { V, t, f } = useApp();
  const mills = V.millsWhere('cashCount');
  // The newest count of each mill (V.cash has the newest first).
  const newest = new Map<Id, CashRow>();
  for (const c of V.cash) if (!newest.has(c.mill_id)) newest.set(c.mill_id, c);
  const last = [...newest.values()];
  const short = last.reduce((sum, c) => (c.diff != null && c.diff < -SMALL ? sum - c.diff : sum), 0);
  const lastAt = last.reduce((at, c) => (c.created_at > at ? c.created_at : at), '');
  return (
    <Page name="cash">
      <TwoFigures figures={[
        { label: t('cashLast'), value: last.length ? f.jt(last.reduce((sum, c) => sum + Number(c.counted_rp), 0)) : '–', note: last.length ? f.when(lastAt) : t('cashNone') },
        { label: t('cashShortT'), value: short ? f.jt(short) : 'Rp0', color: short ? 'neg' : '', note: t('cashShortS') },
      ]} />
      {mills.length > 0 && (
        <>
          <Heading>{t('cashCountT')}</Heading>
          <SaveForm name="cash" plain onSave={countCash}>
            <MillPick mills={mills} />
            <Field name="counted_rp" label={t('cashCountL')} type="number" required min={0} max={1000000000000} />
            <Field name="note" label={t('note')} maxLength={200} />
            <p className="lab">{t('cashHint')}</p>
            <button className="pill k" type="submit">{t('cashSave')}</button>
          </SaveForm>
        </>
      )}
      <Heading>{t('cashAll')}</Heading>
      {V.cash.length ? V.cash.slice(0, 60).map((c) => <CashCountRow key={c.id} c={c} />) : <Empty>{t('cashNone')}</Empty>}
    </Page>
  );
}

/** One count: who counted, how much there was and how much there should have been. */
function CashCountRow({ c }: { c: CashRow }) {
  const { V, t, f } = useApp();
  return (
    <div className="row cw" style={{ alignItems: 'flex-start' }}>
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{f.rp(Number(c.counted_rp))}</div>
        <div className="s" style={{ display: 'block' }}>{millPrefix(V, c.mill_id)}{f.when(c.created_at)} · {V.who(c.created_by)}{c.note ? ` · ${c.note}` : ''}<Waiting r={c} /></div>
      </div>
      <div className="r">
        <Difference diff={c.diff} />
        {c.expected_rp != null && <small>{t('cashShould')(f.rp(Number(c.expected_rp)))}</small>}
      </div>
      {V.owner && !c._pending && <HideButton table="cash_counts" id={c.id} />}
      {c.parts && <HowItAddsUp c={c} />}
    </div>
  );
}

/** "Rp50.000 short", "exact" or "first count". */
function Difference({ diff }: { diff: number | null }) {
  const { t, f } = useApp();
  if (diff == null) return <span className="">{t('cashFirst')}</span>;
  if (Math.abs(diff) <= SMALL) return <span className="">{diff === 0 ? t('cashExact') : t('cashNear')(f.rp(diff))}</span>;
  return diff < 0 ? <span className="neg">{t('cashShortL')(f.rp(-diff))}</span> : <span className="wrn">{t('cashOverL')(f.rp(diff))}</span>;
}

/** What was added to and taken from the cash box since the count before. */
const SIGN: Record<CashPart, string> = { opening: '', sales: '+', repaid: '+', paddy: '−', expenses: '−', advances: '−' };
function HowItAddsUp({ c }: { c: CashRow }) {
  const { t, f } = useApp();
  return (
    <details className="parts">
      <summary>{t('partsT')}</summary>
      {(Object.entries(t('cashParts')) as [CashPart, string][]).map(([k, label]) => <div key={k}><span>{label}</span><b>{SIGN[k]}{f.rp(Number(c.parts?.[k] || 0))}</b></div>)}
      <div className="sum"><span>{t('cashShouldL')}</span><b>{f.rp(Number(c.expected_rp))}</b></div>
    </details>
  );
}
