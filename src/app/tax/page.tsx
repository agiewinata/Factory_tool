'use client';

// Tax: what is due this month and until when, how it is worked out, and the details it needs from the owner.
import { DateField, Pick, SaveForm } from '@/components/ui/Form';
import { Empty, Facts, Hint, Lead, Note, Section } from '@/components/ui/Layout';
import { MoneyField } from '@/components/ui/Money';
import Page from '@/components/ui/Page';
import type { TaxPlan } from '@/lib/model';
import { saveTax } from '@/lib/save-forms';
import { useApp } from '@/lib/store';

export default function TaxPage() {
  return <Page name="tax"><ThisMonth /><TaxHow /><TaxForm /></Page>;
}

/** The total and what it is made of. */
function ThisMonth() {
  const { V, t, f } = useApp(), { tax } = V;
  if (!tax) return null;
  if (!tax.total && !tax.plan?.final) return <Empty>{t('taxEmpty')}</Empty>;
  return (
    <>
      <Lead label={t('taxEst')(f.monthName(tax.month, tax.year))} value={f.rp(tax.total)} note={t('payBy')(f.dateLong(tax.payBy), tax.daysLeft)} />
      <Facts rows={tax.items.map((i) => ({ label: t(i.key), value: f.rp(i.rp), note: t(`${i.key}s`) }))} />
      <Hint>{t('reportBy')(f.dateShort(tax.reportBy))} {t('taxNote')}</Hint>
    </>
  );
}

/** The tax sum, line by line, with what to watch out for. */
function TaxHow() {
  const { V, t, f } = useApp();
  if (!V.tax?.plan) return null;
  const { plan: p, yearly, month, year } = V.tax;
  return (
    <Section title={t('howT')}>
      {p.final ? (
        <>
          <Facts rows={[
            { label: t('howMonth')(f.monthName(month, year)), value: f.rp(p.monthRp) },
            { label: t('howBefore'), value: f.rp(p.beforeRp) },
            p.free > 0 && p.beforeRp < p.free && { label: t('howFree'), value: '−' + f.rp(Math.min(p.free, p.beforeRp + p.monthRp) - p.beforeRp) },
            p.free > 0 && { label: t('howFreeLeft'), value: f.rp(p.freeLeft) },
            { label: t('howBase'), value: f.rp(p.base) },
            { label: t('howTax'), value: f.rp(p.tax), sum: true },
          ]} />
          <Hint>{t('taxNoReport')}</Hint>
        </>
      ) : <Hint>{t('howNormal')}</Hint>}
      <RateNote p={p} />
      {p.final && p.over && <Note tone="warn" icon="warning">{t('taxOver')}</Note>}
      {p.final && p.overLast && <Note tone="warn" icon="warning">{t('taxOverLast')}</Note>}
      {p.otherRp > 0 && <Hint>{t('taxOther')(f.rp(p.otherRp))}</Hint>}
      <Hint>{t('taxYearly')(yearly.year, f.dateShort(yearly.due), yearly.daysLeft)}</Hint>
      <Hint>{t('taxAdvice')}</Hint>
    </Section>
  );
}

/** Until when the business may use the 0.5% rate, or why it may not. */
function RateNote({ p }: { p: TaxPlan }) {
  const { t } = useApp();
  if (p.why) {
    const why = t('taxWhy')[p.why];
    return <Note tone="warn" icon="warning">{typeof why === 'function' ? why(p.until) : why}</Note>;
  }
  if (p.regime !== 'final05') return null;
  if (p.until) return <Hint>{t('taxUntil')(p.until)}</Hint>;
  return p.entity === 'person' ? <Hint>{t('taxPerson')}</Hint> : null;
}

/** The owner's tax details: the kind of business, the rate, and the fixed amounts each month. */
function TaxForm() {
  const { V, data, t } = useApp();
  const x = data.tax, year = Number(V.day.slice(0, 4));
  if (!V.canSee('tax') || !x) return null;
  return (
    <Section title={t('taxSetT')}>
      <SaveForm name="tax" onSave={saveTax}>
        <Pick name="entity" label={t('entityL')} options={Object.entries(t('entities'))} value={x.entity || 'person'} />
        <Pick name="regime" label={t('regimeL')} options={Object.entries(t('regimes'))} value={x.regime || 'final05'} />
        <DateField name="registered_on" label={t('regL')} min="1950-01-01" max={V.day} value={x.registered_on} />
        <MoneyField name="prior_turnover_rp" label={t('priorL')(year)} value={Number(x.prior_year) === year ? x.prior_turnover_rp ?? 0 : 0} hint={t('priorHint')} />
        <h2>{t('taxSet')}</h2>
        <MoneyField name="pph21_monthly" label={t('pph21')} value={x.pph21_monthly} />
        <MoneyField name="pph23_monthly" label={t('pph23')} value={x.pph23_monthly} />
        <MoneyField name="pph25_monthly" label={t('pph25')} value={x.pph25_monthly} />
      </SaveForm>
    </Section>
  );
}
