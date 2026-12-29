'use client';

// Name, village and phone number of a farmer: a new one, or one that is already there (`r`).
import { useApp } from '@/lib/store';
import type { Farmer } from '@/lib/types';
import { Field, SaveForm, type Values } from '../ui/Form';

export default function FarmerForm({ r, onSave }: { r?: Farmer; onSave: (v: Values) => Promise<void | 'queued'> }) {
  const { t } = useApp();
  return (
    <SaveForm name="farmer" plain onSave={onSave}>
      <Field name="name" label={t('farmerName')} required maxLength={80} value={r?.name} autoComplete="off" />
      <Field name="village" label={t('farmerVillage')} maxLength={80} value={r?.village} autoComplete="off" />
      <Field name="phone" label={t('phoneL')} type="tel" maxLength={20} value={r?.phone} autoComplete="off" />
      <p className="lab" style={{ marginBottom: 12 }}>{t('phoneHint')}</p>
      <button className="pill k" type="submit">{t('save')}</button>
    </SaveForm>
  );
}
