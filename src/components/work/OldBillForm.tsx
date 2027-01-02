'use client';

// A bill from before the app: who still owes, how much, and since when.
import { addOldBill } from '@/lib/saves-credit';
import { today } from '@/lib/saves';
import { useApp } from '@/lib/store';
import { Field, SaveForm } from '../ui/Form';

const MOST_NAMES = 500;
export default function OldBillForm() {
  const { data, t } = useApp();
  return (
    <SaveForm name="oldbill" plain onSave={addOldBill}>
      <datalist id="dl-owing">{data.buyers.slice(0, MOST_NAMES).map((b) => <option key={b.id} value={b.name} />)}</datalist>
      <Field name="buyer" label={t('buyer')} required maxLength={80} list="dl-owing" autoComplete="off" />
      <div className="two">
        <Field name="amount_rp" label={t('amountRp')} type="number" required min={1} max={100000000000} />
        <Field name="since_on" label={t('oldBillSince')} type="date" required min="2000-01-01" max={today()} value={today()} />
      </div>
      <Field name="note" label={t('note')} maxLength={200} />
      <button className="pill o" type="submit">{t('save')}</button>
    </SaveForm>
  );
}
