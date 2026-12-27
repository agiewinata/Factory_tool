'use client';

// Money the mill spent: on what, how much, and when. With `id` it puts right an expense that was typed wrongly.
import { useState } from 'react';
import * as M from '@/lib/model';
import { addExpense, today } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { DateField, Field, MillPick, Pick, SaveForm } from '../../ui/Form';
import { MoneyField } from '../../ui/Money';
import { findRecord } from '@/lib/lines';
import type { Expense } from '@/lib/types';
import type { FormProps } from '../FormSheet';
import HowPick from './HowPick';

export default function ExpenseForm({ id }: FormProps) {
  const { V, data, t } = useApp();
  const [wrong] = useState(() => (id ? findRecord(data, 'expenses', id) as Expense | undefined : undefined)); // saving deletes it
  const [amount, setAmount] = useState(0), [mill, setMill] = useState(wrong?.mill_id);
  return (
    <SaveForm name="expense" onSave={(v) => addExpense(v, wrong?.id)}>
      <MillPick mills={V.millsWhere('expensesAdd')} value={wrong?.mill_id} onChange={setMill} />
      <Pick name="kind" label={t('expKind')} options={M.EXPENSE_KINDS.map((k) => [k, t('expKinds')[k]] as const)} value={wrong?.kind} />
      <MoneyField name="amount_rp" label={t('amountRp')} value={wrong?.amount_rp} required onDigits={(d) => setAmount(Number(d))} />
      <HowPick label={t('payHowQ')} start={wrong?.how} out={{ amount, mill }} />
      <DateField name="spent_on" label={t('dateL')} required max={today()} value={wrong ? String(wrong.spent_on).slice(0, 10) : today()} />
      <Field name="note" label={t('note')} value={wrong?.note} optional maxLength={200} />
    </SaveForm>
  );
}
