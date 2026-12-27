'use client';

// The pieces the last step is made of: lines of a label and a value, and small boxes.
import type { ReactNode } from 'react';
import { useApp } from '@/lib/store';
import type { ExtraKey, StepProps } from '@/lib/flow';

/** The list to check. It starts with the mill. */
export function Review({ mill, children }: { mill: string; children: ReactNode }) {
  const { t } = useApp();
  return <div className="review" style={{ margin: '10px 0 18px' }}><Line label={t('mills')}>{mill}</Line>{children}</div>;
}
/** One line. `tone` colours the value: pos is green, neg is red. */
export function Line({ label, tone = '', children }: { label: string; tone?: string; children: ReactNode }) {
  return <div><span>{label}</span><b style={{ fontWeight: 500 }} className={tone}>{children}</b></div>;
}
/** The line that matters most, in bigger letters. */
export function Total({ label, tone, children }: { label: string; tone?: string; children: ReactNode }) {
  return <div><span>{label}</span><b className={`tot${tone ? ' ' + tone : ''}`}>{children}</b></div>;
}

/** A number box that may stay empty. A comma becomes a point. */
export function Extra({ name, label, flow, change }: { name: ExtraKey; label: string } & Omit<StepProps, 's'>) {
  const { t } = useApp();
  return (
    <label className="fld sm">
      <span>{label} <i>({t('optional')})</i></span>
      <input data-extra={name} value={flow.extra[name]} onChange={(e) => change({ extra: { ...flow.extra, [name]: e.target.value.replace(',', '.') } })} inputMode="decimal" autoComplete="off" />
    </label>
  );
}
