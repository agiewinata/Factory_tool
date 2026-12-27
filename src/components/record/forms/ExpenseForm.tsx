'use client';

// Money the mill spent: on what, how much, and when.
import * as M from '@/lib/model';
import { addExpense, today } from '@/lib/save-forms';
import { useApp } from '@/lib/store';
import { DateField, Field, MillPick, Pick, SaveForm } from '../../ui/Form';
import { MoneyField } from '../../ui/Money';
import HowPick from './HowPick';

export default function ExpenseForm() {
  const { V, t } = useApp();
  return (
    <SaveForm name="expense" onSave={addExpense}>
      <MillPick mills={V.millsWhere('expensesAdd')} />
      <Pick name="kind" label={t('expKind')} options={M.EXPENSE_KINDS.map((k) => [k, t('expKinds')[k]] as const)} />
      <MoneyField name="amount_rp" label={t('amountRp')} required />
      <HowPick label={t('payHowQ')} />
      <DateField name="spent_on" label={t('dateL')} required max={today()} value={today()} />
      <Field name="note" label={t('note')} optional maxLength={200} />
    </SaveForm>
  );
}
