'use client';

// Tax: what is due this month, how it is worked out, and the details it needs from the owner.
import type { ReactNode } from 'react';
import { useApp } from '@/lib/store';
import { saveTax } from '@/lib/saves';
import type { TaxPlan } from '@/lib/model';
import TaxSummary from '@/components/shared/TaxSummary';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import Page from '@/components/ui/Page';

export default function TaxPage() {
  const { S } = useApp();
  const now = <><TaxSummary /><TaxHow /></>;
  return (
    <Page name="tax" wide>
      {S.mode === 'phone' ? <>{now}<TaxForm /></> : <div className="wlegal"><div>{now}</div><div><TaxForm /></div></div>}
    </Page>
  );
}

/** The tax sum, line by line, with what to watch out for. */
function TaxHow() {
  const { V, t, f } = useApp();
  if (!V.tax?.plan) return null;
  const { plan: p, yearly, month, year } = V.tax;
  return (
    <div className="how">
      {p.final ? (
        <>
          <Line label={t('howMonth')(f.monthName(month, year))}>{f.rp(p.monthRp)}</Line>
          <Line label={t('howBefore')}>{f.rp(p.beforeRp)}</Line>
          {p.free > 0 && p.beforeRp < p.free && <Line label={t('howFree')}>−{f.rp(Math.min(p.free, p.beforeRp + p.monthRp) - p.beforeRp)}</Line>}
          {p.free > 0 && <Line label={t('howFreeLeft')}>{f.rp(p.freeLeft)}</Line>}
          <Line label={t('howBase')}>{f.rp(p.base)}</Line>
          <Line label={t('howTax')} className="k">{f.rp(p.tax)}</Line>
          <p className="e-note">{t('taxNoReport')}</p>
        </>
      ) : <p className="e-note">{t('howNormal')}</p>}
      <RateNote p={p} />
      {p.final && p.over && <p className="e-note wrn">{t('taxOver')}</p>}
      {p.final && p.overLast && <p className="e-note wrn">{t('taxOverLast')}</p>}
      {p.otherRp > 0 && <p className="e-note">{t('taxOther')(f.rp(p.otherRp))}</p>}
      <p className="e-note">{t('taxYearly')(yearly.year, f.dateShort(yearly.due), yearly.daysLeft)}</p>
      <p className="e-note">{t('taxAdvice')}</p>
    </div>
  );
}

const Line = ({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) => (
  <div className="e-tr"><i style={{ background: 'transparent' }} /><span>{label}</span><b className={className}>{children}</b></div>
);

/** Until when the business may use the 0.5% rate, or why it may not. */
function RateNote({ p }: { p: TaxPlan }) {
  const { t } = useApp();
  if (p.why) {
    const why = t('taxWhy')[p.why];
    return <p className="e-note wrn">{typeof why === 'function' ? why(p.until) : why}</p>;
  }
  if (p.regime !== 'final05') return null;
  if (p.until) return <p className="e-note">{t('taxUntil')(p.until)}</p>;
  return p.entity === 'person' ? <p className="e-note">{t('taxPerson')}</p> : null;
}

/** The owner's tax details: the kind of business, the rate, and the fixed amounts each month. */
function TaxForm() {
  const { V, data, t } = useApp();
  const x = data.tax, year = Number(V.day.slice(0, 4));
  if (!V.canSee('tax') || !x) return null;
  const monthly = { type: 'number', min: 0, max: 100000000000 };
  return (
    <SaveForm name="tax" onSave={saveTax}>
      <h2 className="sec">{t('taxSetT')}</h2>
      <Pick name="entity" label={t('entityL')} options={Object.entries(t('entities'))} value={x.entity || 'person'} />
      <Pick name="regime" label={t('regimeL')} options={Object.entries(t('regimes'))} value={x.regime || 'final05'} />
      <Field name="registered_on" label={t('regL')} type="date" min="1950-01-01" max={V.day} value={x.registered_on} />
      <Field name="prior_turnover_rp" label={t('priorL')(year)} type="number" min={0} max={1000000000000} value={Number(x.prior_year) === year ? x.prior_turnover_rp ?? 0 : 0} />
      <p className="lab" style={{ margin: '-4px 0 10px' }}>{t('priorHint')}</p>
      <h2 className="sec">{t('taxSet')}</h2>
      <Field name="pph21_monthly" label="PPh 21" {...monthly} value={x.pph21_monthly ?? 0} />
      <Field name="pph23_monthly" label="PPh 23" {...monthly} value={x.pph23_monthly ?? 0} />
      <Field name="pph25_monthly" label="PPh 25" {...monthly} value={x.pph25_monthly ?? 0} />
      <button className="pill k" type="submit">{t('saveSet')}</button>
    </SaveForm>
  );
}
