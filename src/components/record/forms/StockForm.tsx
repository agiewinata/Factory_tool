'use client';

// Counting the warehouse: type what is really there, and the app works out the difference with its records.
import { useState } from 'react';
import { countStock } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import type { Item } from '@/lib/types';
import { Field, Pick, SaveForm } from '../../ui/Form';
import { MoneyField } from '../../ui/Money';
import type { FormProps } from '../FormSheet';
import { STOCK_ITEMS } from '../../shared/StockList';

/** `id`: the mill to start with. */
export default function StockForm({ id }: FormProps) {
  const { S, V, t, f } = useApp();
  const mills = V.millsWhere('adjust');
  const [mill, setMill] = useState(() => (mills.find((m) => m.id === (id ?? S.mill)) ?? mills[0])?.id ?? '');
  const [item, setItem] = useState<Item>('paddy');
  const [typed, setTyped] = useState('');
  const known = Math.round(V.snapOf(mill)?.stock[item] ?? 0), diff = Number(typed) - known;
  const now = known < 0 ? t('stockMinus') : t('stockKnown')(f.kilos(known));
  return (
    <SaveForm name="adjust" onSave={countStock}>
      <p className="lab">{t('stockCountS')}</p>
      {mills.length > 1
        ? <Pick name="mill_id" label={t('millL')} value={mill} options={mills.map((m) => [m.id, m.name] as const)} onChange={(e) => setMill(e.target.value)} />
        : <input type="hidden" name="mill_id" value={mill} />}
      <Pick name="item" label={t('itemL')} value={item} options={STOCK_ITEMS.map((k) => [k, t('items')[k]] as const)} onChange={(e) => setItem(e.target.value as Item)} />
      <MoneyField name="kg" label={t('stockThere')} plain required onDigits={setTyped} hint={typed && diff ? t('stockDiff')(`${diff > 0 ? '+' : '−'}${f.kilos(Math.abs(diff))}`) : now} />
      <Field name="note" label={t('note')} optional maxLength={120} />
    </SaveForm>
  );
}
