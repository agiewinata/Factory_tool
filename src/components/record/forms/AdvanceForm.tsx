'use client';

// Advances to farmers (kasbon): lending money, and getting it back in cash or by transfer.
import { giveAdvance, repayAdvance, today } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { DateField, Field, MillPick, SaveForm } from '../../ui/Form';
import { Facts } from '../../ui/Layout';
import { MoneyField } from '../../ui/Money';
import type { FormProps } from '../FormSheet';
import HowPick from './HowPick';
import NameField from './NameField';

export function AdvanceForm({ id }: FormProps) {
  const { V, data, t } = useApp();
  return (
    <SaveForm name="advance" onSave={giveAdvance}>
      <NameField name="farmer" label={t('farmer')} people={data.farmers} value={data.farmers.find((x) => x.id === id)?.name} />
      <MoneyField name="amount_rp" label={t('amountRp')} required hint={t('advHint')} />
      <HowPick label={t('advHowQ')} />
      <DateField name="given_on" label={t('dateL')} required max={today()} value={today()} />
      <MillPick mills={V.millsWhere('advancesAdd')} optional />
      <Field name="note" label={t('note')} optional maxLength={200} />
    </SaveForm>
  );
}

/** Starts with everything that is left; less is fine. */
export function RepayForm({ id }: FormProps) {
  const { V, t, f } = useApp();
  const left = V.advLeft.get(id!)?.left || 0;
  return (
    <SaveForm name="repay" data={{ 'data-fid': id! }} onSave={(v) => repayAdvance(id!, v)}>
      <Facts rows={[{ label: t('farmer'), value: V.farmerName(id) }, { label: t('advLeftL'), value: f.rp(left), sum: true }]} />
      <MoneyField name="amount_rp" label={t('repayQ')} value={left} required />
      <HowPick label={t('getHowQ')} />
      <MillPick mills={V.millsWhere('advancesAdd')} />
    </SaveForm>
  );
}
