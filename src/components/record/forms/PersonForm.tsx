'use client';

// The phone number (and village) of a farmer or buyer. Their name stays: it is on every receipt.
import { closeSheet } from '@/lib/actions';
import { savePerson } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { Field, SaveForm } from '../../ui/Form';
import type { FormProps } from '../FormSheet';

export default function PersonForm({ table, id }: FormProps & { table: 'farmers' | 'buyers' }) {
  const { data, t } = useApp();
  const p = data[table].find((x) => x.id === id);
  if (!p) return null;
  return (
    <SaveForm name="person" onSave={async (v) => { await savePerson(table, p.id, v); closeSheet(); }}>
      <p><b>{p.name}</b></p>
      <Field name="phone" label={t('phoneL')} type="tel" value={p.phone} maxLength={20} optional autoComplete="off" hint={t('phoneHint')} />
      {table === 'farmers' && <Field name="village" label={t('villageL')} value={p.village} maxLength={80} optional autoComplete="off" />}
    </SaveForm>
  );
}
