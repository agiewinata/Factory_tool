'use client';

// The forms that open on top of a page. Each has its own file in forms/; what they save is in lib/save-forms.ts.
import type { ComponentType } from 'react';
import { useApp, type FormName } from '@/lib/store';
import type { Id } from '@/lib/types';
import { AdvanceForm, RepayForm } from './forms/AdvanceForm';
import CashForm from './forms/CashForm';
import ExpenseForm from './forms/ExpenseForm';
import NewMill from './forms/NewMill';
import OrderForm from './forms/OrderForm';
import PersonForm from './forms/PersonForm';
import RefuseForm from './forms/RefuseForm';
import StockForm from './forms/StockForm';
import { CompanyForm, InviteForm, MemberForm } from './forms/TeamForms';
import SheetHead from './SheetHead';

/** `id`: the farmer, buyer, person, mill or record the form is about, when it is about one. */
export interface FormProps { id?: Id }
const FORMS: Record<FormName, ComponentType<FormProps>> = {
  expense: ExpenseForm, advance: AdvanceForm, repay: RepayForm, cash: CashForm, stock: StockForm, order: OrderForm,
  farmer: (p) => <PersonForm table="farmers" {...p} />, buyer: (p) => <PersonForm table="buyers" {...p} />,
  member: MemberForm, invite: InviteForm, company: CompanyForm, newmill: NewMill, refuse: RefuseForm,
};

export default function FormSheet({ form, id }: { form: FormName; id?: Id }) {
  const { t } = useApp();
  const Form = FORMS[form];
  return <><SheetHead title={form === 'expense' && id ? t('fixT') : t('formT')[form]} /><div className="sbody"><Form id={id} /></div></>;
}
