'use client';

// Boxes for an amount in rupiah or a weight: the dots appear while typing, and below money the amount the way people say it ("45 juta").
import { useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useBase } from '@/lib/store';
import { Labelled } from './Form';

type BoxProps = { digits: string; onDigits: (digits: string) => void; onInput?: () => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onInput'>;

/** The box itself. It gives back only the digits: '1250000'. */
export function MoneyBox({ digits, onDigits, onInput, ...input }: BoxProps) {
  const { f } = useBase();
  const box = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null); // how many digits stand to the left of the cursor
  const shown = f.dots(digits);
  // The dots move while typing, so the cursor is put back behind the same digit.
  useLayoutEffect(() => {
    if (caret.current == null || !box.current) return;
    let at = 0;
    for (let seen = 0; at < shown.length && seen < caret.current; at++) if (/\d/.test(shown[at])) seen++;
    box.current.setSelectionRange(at, at);
    caret.current = null;
  });
  return (
    <input
      ref={box} type="text" inputMode="numeric" autoComplete="off" maxLength={18} {...input} value={shown}
      onChange={(e) => {
        const { value, selectionStart } = e.target;
        caret.current = value.slice(0, selectionStart ?? value.length).replace(/\D/g, '').length;
        onInput?.();
        onDigits(value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''));
      }}
    />
  );
}

interface FieldProps {
  label: ReactNode; name: string; /** What stands in it at the start. */ value?: number | null; hint?: ReactNode; optional?: boolean; required?: boolean;
  /** A weight or another whole number: with the dots, but not in words. */
  plain?: boolean;
  onDigits?: (digits: string) => void;
}
/** An amount in a form. */
export function MoneyField({ label, name, value, hint, optional, required, plain, onDigits }: FieldProps) {
  const { f } = useBase();
  const [digits, setDigits] = useState(value == null || (!value && !required) ? '' : String(Math.round(value)));
  const words = !plain && f.spoken(Number(digits));
  const below = words && hint ? <><b>{words}</b><br />{hint}</> : words ? <b>{words}</b> : hint;
  return (
    <Labelled {...{ label, name, optional }} hint={below}>
      {({ onInput, ...more }) => <MoneyBox name={name} data-money required={required} digits={digits} onDigits={(d) => { setDigits(d); onDigits?.(d); }} onInput={onInput} {...more} />}
    </Labelled>
  );
}
