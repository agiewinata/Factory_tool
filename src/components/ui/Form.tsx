'use client';

import { useRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { useApp } from '@/lib/store';
import { errMsg, toast } from '@/lib/actions';
import { refresh } from '@/lib/refresh';
import type { Mill } from '@/lib/types';

export type Values = Record<string, string>;

/**
 * A form that saves something. `onSave` gets what was typed and throws when it is not right (the reason shows at the bottom).
 * After saving it says "Saved", brings the numbers up to date and clears the form. When onSave returns 'queued' (a new record that
 * waits on this phone) it already said so, and only the form is cleared. With 'done' it did everything itself.
 * `data` adds more data attributes, for the browser tests: data={{ 'data-id': mill.id }}.
 */
export function SaveForm({ name, onSave, children, plain = false, className = 'set', style, data }: {
  name: string; onSave: (v: Values) => Promise<void | 'queued' | 'done'>; children: ReactNode; plain?: boolean; className?: string; style?: React.CSSProperties;
  data?: Record<`data-${string}`, string>;
}) {
  const { t } = useApp();
  const busy = useRef(false);
  return (
    <form
      {...data}
      className={className || undefined} data-form={name} style={plain ? { border: 0, paddingTop: 0, ...style } : style}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy.current) return; // a double tap saves once
        busy.current = true;
        const form = e.currentTarget;
        try {
          const how = await onSave(Object.fromEntries(new FormData(form).entries()) as Values);
          if (how === 'done') return;
          if (how !== 'queued') { toast(t('setSaved')); await refresh({ force: true }); }
          form.reset();
        } catch (err) { toast(errMsg(err)); } finally { busy.current = false; }
      }}
    >{children}</form>
  );
}

/** A label with one text, number or date box. Numbers are whole unless `step` says otherwise. */
export function Field({ label, className = 'fld', value, ...input }: { label: ReactNode; className?: string; value?: string | number | null } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  const number = input.type === 'number' ? { inputMode: 'numeric' as const, step: 1 } : {};
  return <label className={className}><span>{label}</span><input type="text" defaultValue={value ?? ''} {...number} {...input} /></label>;
}

/** A label with a list to pick from. It follows the saved value until someone picks another. */
export function Pick({ label, options, value, className = 'fld', ...select }: { label: ReactNode; options: readonly (readonly [string, string])[]; value?: string; className?: string } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value'>) {
  return (
    <label className={className}><span>{label}</span>
      <select key={value} defaultValue={value} {...select}>{options.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</select>
    </label>
  );
}

/** Cash or bank transfer. Only cash goes through the cash box. */
export function HowPick() {
  const { t } = useApp();
  return <Pick name="how" label={t('howL')} options={Object.entries(t('hows'))} />;
}

/** Which mill, starting with the one that was open: its cash box is the one that changes. With only one mill it is filled in by itself. */
export function MillPick({ mills, optional = false }: { mills: Mill[]; optional?: boolean }) {
  const { S, t } = useApp();
  if (mills.length < 2) return <input type="hidden" name="mill_id" value={mills[0]?.id || ''} />;
  return <Pick name="mill_id" label={t('mills')} value={mills.find((m) => m.id === S.mill)?.id} options={[...mills.map((m) => [m.id, m.name] as const), ...(optional ? [['', t('anyMill')] as const] : [])]} />;
}
