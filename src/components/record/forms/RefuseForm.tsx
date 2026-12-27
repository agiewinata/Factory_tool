'use client';

// The owner does not want a purchase to be paid: why not. The clerk and the manager see the reason on the record.
import { refusePay } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { Field, SaveForm } from '../../ui/Form';
import { Facts } from '../../ui/Layout';
import * as M from '@/lib/model';
import { findRecord } from '@/lib/lines';
import type { Purchase } from '@/lib/types';
import type { FormProps } from '../FormSheet';

export default function RefuseForm({ id }: FormProps) {
  const { V, data, t, f } = useApp();
  const r = findRecord(data, 'paddy_purchases', id!) as Purchase | undefined;
  if (!r) return null;
  return (
    <SaveForm name="refuse" onSave={(v) => refusePay(r.id, v)} button={t('okPayNo')}>
      <Facts rows={[{ label: t('farmer'), value: V.farmerName(r.farmer_id) }, { label: t('toPay'), value: f.rp(M.dueOf(r)), sum: true }]} />
      <Field name="why" label={t('payNoWhyQ')} required maxLength={200} autoComplete="off" hint={t('payNoWhyS')} />
    </SaveForm>
  );
}
