'use client';

// Forms. The name of a box stands above it, and what is wrong with it stands right below it, in the app's own language.
import { createContext, useContext, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { errMsg, toast } from '@/lib/actions';
import { waNumber } from '@/lib/receipt';
import { refresh } from '@/lib/refresh';
import { useApp, useBase } from '@/lib/store';
import type { Mill } from '@/lib/types';

export type Values = Record<string, string>;
type Box = HTMLInputElement | HTMLSelectElement;

/** What is wrong with each box, by its name, and how to clear it once someone types. */
const Problems = createContext<{ of: Record<string, string>; clear: (name: string) => void }>({ of: {}, clear: () => {} });

/** What is wrong with one box, for a box that is made somewhere else. */
export function useProblem(name: string) {
  const { of, clear } = useContext(Problems);
  return { wrong: of[name], clear: () => clear(name) };
}

/** Browsers take "rini@gmail" for an address; a real one also has something after a dot. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
/** Checks the boxes with the rules they carry (required, min, max, type) and says it in our own words. */
function useCheck() {
  const { t, f } = useBase();
  return (box: Box): string => {
    const v = box.validity;
    if (box.type === 'email' && box.value && !EMAIL.test(box.value.trim())) return t('emailBad');
    if (box.type === 'tel' && box.value.trim() && !waNumber(box.value)) return t('phoneBad');
    if (!v || v.valid) return '';
    if (v.customError) return box.validationMessage;
    const { min = '', max = '', type } = box as HTMLInputElement;
    const limit = (x: string) => (type === 'date' ? f.dateYear(x) : f.fmt(Number(x), Number(x) % 1 ? 1 : 0));
    if (v.valueMissing) return t('needed');
    if (v.typeMismatch) return t('emailBad');
    if (v.rangeUnderflow) return t('atLeast')(limit(min));
    if (v.rangeOverflow) return t('atMost')(limit(max));
    if (v.tooShort) return t('pwShort');
    return v.patternMismatch ? t('codeBad') : t('numberBad');
  };
}
/** The values of a form. An amount of money is typed with dots in it, and leaves the form without them. */
function valuesOf(form: HTMLFormElement): Values {
  const values = Object.fromEntries(new FormData(form).entries()) as Values;
  for (const box of form.querySelectorAll<HTMLInputElement>('[data-money]')) values[box.name] = box.value.replace(/\D/g, '');
  return values;
}

interface PlainProps { name: string; onSubmit: (v: Values) => Promise<unknown>; children: ReactNode; data?: Record<`data-${string}`, string>; button: ReactNode }
/** A form with its button. What `onSubmit` throws shows above the button. `button` is the words on it, or the whole button row. */
export function PlainForm({ name, onSubmit, children, data, button }: PlainProps) {
  const check = useCheck();
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const submit = async (form: HTMLFormElement) => {
    if (running.current) return; // a double tap saves once
    const wrong = ([...form.elements] as Box[]).filter((box) => box.name && check(box));
    setProblems(Object.fromEntries(wrong.map((box) => [box.name, check(box)])));
    setError('');
    if (wrong.length) { wrong[0].focus(); return; }
    running.current = true;
    setBusy(true);
    try { await onSubmit(valuesOf(form)); } catch (e) { setError(errMsg(e)); }
    running.current = false;
    setBusy(false);
  };
  const clear = (box: string) => { if (problems[box]) setProblems({ ...problems, [box]: '' }); };
  return (
    <form className="form" noValidate data-form={name} {...data} onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
      <Problems value={{ of: problems, clear }}>{children}</Problems>
      <p className="err" role="alert">{error}</p>
      {typeof button === 'string' ? <button className="btn k wide" type="submit" disabled={busy}>{button}</button> : button}
    </form>
  );
}

/**
 * A form that saves something and says so. When `onSave` gives back 'done' it said so itself.
 * It keeps what was typed, unless `clear` is set.
 */
export function SaveForm({ onSave, button, ...rest }: Omit<PlainProps, 'onSubmit' | 'button'> & { onSave: (v: Values) => Promise<unknown>; button?: ReactNode }) {
  const { t } = useApp();
  const save = async (v: Values) => {
    if (await onSave(v) === 'done') return;
    toast(t('setSaved'));
    await refresh({ force: true });
  };
  return <PlainForm {...rest} onSubmit={save} button={button ?? t('save')} />;
}

/** A box with its name above it, and below it what is wrong or what to know. */
export function Labelled({ label, name, optional, hint, children }: { label: ReactNode; name: string; optional?: boolean; hint?: ReactNode; children: (more: { 'aria-invalid'?: true; onInput: () => void }) => ReactNode }) {
  const { t } = useBase();
  const { of, clear } = useContext(Problems);
  return (
    <label className="fld">
      <span>{label}{optional && <i> ({t('optional')})</i>}</span>
      {children({ 'aria-invalid': of[name] ? true : undefined, onInput: () => clear(name) })}
      {of[name] && <span className="err" role="alert">{of[name]}</span>}
      {hint && <small>{hint}</small>}
    </label>
  );
}

type FieldProps = { label: ReactNode; name: string; value?: string | number | null; hint?: ReactNode; optional?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'name'>;
/** One text or number box. Numbers are whole unless `step` says otherwise. */
export function Field({ label, name, value, hint, optional, ...input }: FieldProps) {
  const number = input.type === 'number' ? { inputMode: 'numeric' as const, step: 1 } : {};
  return <Labelled {...{ label, name, optional, hint }}>{(more) => <input type="text" name={name} defaultValue={value ?? ''} {...number} {...input} {...more} />}</Labelled>;
}
/** A number box that also takes decimals. */
export const Decimal = (props: FieldProps) => <Field type="number" inputMode="decimal" step="any" {...props} />;

/** A date, with the same date in words below it, so nobody has to wonder which number is the month. */
export function DateField({ label, name, value, optional, hint, ...input }: FieldProps) {
  const { f } = useBase();
  const [day, setDay] = useState(String(value ?? ''));
  return (
    <Labelled {...{ label, name, optional }} hint={/^\d{4}-\d\d-\d\d$/.test(day) ? f.dateFull(day) : hint}>
      {(more) => <input type="date" name={name} defaultValue={value ?? ''} {...input} {...more} onChange={(e) => setDay(e.target.value)} />}
    </Labelled>
  );
}

type Options = readonly (readonly [string, string])[];
/** A list to pick from. It follows the saved value until someone picks another. */
export function Pick({ label, name, options, value, hint, ...select }: { label: ReactNode; name: string; options: Options; value?: string; hint?: ReactNode } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'name'>) {
  return (
    <Labelled {...{ label, name, hint }}>
      {(more) => <select key={value} name={name} defaultValue={value} {...select} {...more}>{options.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</select>}
    </Labelled>
  );
}

/** Which mill: a list when there are several (or none is allowed too), otherwise filled in by itself. */
export function MillPick({ mills, optional = false, value, onChange }: { mills: Mill[]; optional?: boolean; value?: string; onChange?: (id: string) => void }) {
  const { S, t } = useApp();
  if (mills.length < 2) return <input type="hidden" name="mill_id" value={mills[0]?.id || ''} />;
  const open = mills.find((m) => m.id === S.mill)?.id;
  const options: Options = [...(optional ? [['', t('anyMill')] as const] : []), ...mills.map((m) => [m.id, m.name] as const)];
  return <Pick name="mill_id" label={t('millL')} options={options} value={value ?? (optional ? '' : open)} onChange={(e) => onChange?.(e.target.value)} />;
}
