'use client';

// The pieces the last step is made of: lines with a way to change them, small boxes, and "already paid?".
import type { ReactNode } from 'react';
import { stepOf, type ExtraKey, type Flow, type NumberKey, type StepProps } from '@/lib/flow';
import { buySums, mayPayNow } from '@/lib/flow-check';
import type { Tone } from '@/lib/lines';
import { useApp, type App } from '@/lib/store';
import { Tabs } from '../../ui/Layout';
import CashNote from '../CashNote';

/** The list to check. */
export const Review = ({ children }: { children: ReactNode }) => <dl className="review">{children}</dl>;

interface LineProps { label: string; tone?: Tone; sum?: boolean; children: ReactNode; /** Goes back to the step where this was typed. */ edit?: () => void }
export function Line({ label, tone = '', sum, edit, children }: LineProps) {
  const { t } = useApp();
  return (
    <div className={sum ? 'sum' : undefined}>
      <dt>{label}</dt><dd className={tone}>{children}</dd>
      {edit && <button type="button" onClick={edit} aria-label={`${t('changeIt')}: ${label}`}>{t('changeIt')}</button>}
    </div>
  );
}
/** Opens one step to change only that; after it comes the check again. */
export const changeOnly = (step: number): Partial<Flow> => ({ step, hop: true });
/** Goes to the step of a number ('kg', 'price'), or to who it is. */
export const editors = ({ flow, change }: Pick<StepProps, 'flow' | 'change'>) => ({
  who: () => change(changeOnly(1)), to: (key: NumberKey) => () => change(changeOnly(stepOf(flow.kind, key))),
});

/** A number box that may stay empty. A comma becomes a point. */
export function Extra({ name, label, wrong, flow, change }: { name: ExtraKey; label: string; /** What is wrong with it, said straight away. */ wrong?: string | false } & Omit<StepProps, 's'>) {
  const { t } = useApp();
  return (
    <label className="fld">
      <span>{label} <i>({t('optional')})</i></span>
      <input data-extra={name} value={flow.extra[name]} onChange={(e) => change({ extra: { ...flow.extra, [name]: e.target.value.replace(',', '.') } })} inputMode="decimal" autoComplete="off" />
      {wrong && <span className="err">{wrong}</span>}
    </label>
  );
}

const toPay = (app: App, flow: Flow) => { const { total, take } = buySums(app, flow); return total - take; };
/** Not paid yet, or paid straight away in cash or by transfer. Only for people who may mark it as paid. */
export function PaidNow({ flow, change }: Omit<StepProps, 's'>) {
  const app = useApp(), { t } = app;
  if (!mayPayNow(app, flow)) return null;
  const items = [['no', t('notYet')], ['cash', t('hows').cash], ['transfer', t('hows').transfer]] as const;
  return (
    <div className="fld">
      <span>{flow.kind === 'buy' ? t('paidNowBuyQ') : t('paidNowSellQ')}</span>
      <Tabs even attr="paid" items={items} value={flow.paid ?? 'no'} onPick={(k) => change({ paid: k === 'no' ? null : k })} />
      {flow.kind === 'buy' && <CashNote mill={flow.mill} amount={toPay(app, flow)} how={flow.paid} />}
    </div>
  );
}
