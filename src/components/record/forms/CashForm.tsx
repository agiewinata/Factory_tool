'use client';

// Counting the cash box. What should be in it is worked out when it is saved, so nobody can type what the app expects.
import { countCash } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { Field, MillPick, SaveForm } from '../../ui/Form';
import { MoneyField } from '../../ui/Money';

export default function CashForm() {
  const { V, t } = useApp();
  return (
    <SaveForm name="cash" onSave={countCash}>
      <p className="lab">{t('cashHint')}</p>
      <MillPick mills={V.millsWhere('cashCount')} />
      <MoneyField name="counted_rp" label={t('cashCountL')} required />
      <Field name="note" label={t('note')} optional maxLength={200} />
    </SaveForm>
  );
}
