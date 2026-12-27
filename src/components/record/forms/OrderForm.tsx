'use client';

// An order from a buyer: what, how much, and until when.
import * as M from '@/lib/model';
import { addOrder, today } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { DateField, Field, MillPick, Pick, SaveForm } from '../../ui/Form';
import { MoneyField } from '../../ui/Money';
import type { FormProps } from '../FormSheet';
import NameField from './NameField';

const ITEMS = ['rice', 'broken', 'bran', 'husk'] as const;

export default function OrderForm({ id }: FormProps) {
  const { V, data, t } = useApp();
  return (
    <SaveForm name="order" onSave={addOrder}>
      <NameField name="buyer" label={t('buyer')} people={data.buyers} value={data.buyers.find((x) => x.id === id)?.name} />
      <MillPick mills={V.millsWhere('ordersAdd')} />
      <Pick name="item" label={t('itemL')} options={ITEMS.map((i) => [i, t('items')[i]] as const)} />
      <Field name="kg" label={t('kgOrdered')} type="number" required min={1} max={2000000} />
      <MoneyField name="price_per_kg" label={t('priceL')} optional />
      <DateField name="due_on" label={t('dueOn')} optional min={today()} max={M.addDays(today(), 730)} />
      <Field name="note" label={t('note')} optional maxLength={200} />
    </SaveForm>
  );
}
