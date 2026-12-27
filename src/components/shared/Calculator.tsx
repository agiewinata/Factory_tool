'use client';

// The sums of the buying price: the numbers to slide or type, and the answer that comes out of them.
import { useState, type CSSProperties } from 'react';
import { slideCalc } from '@/lib/actions';
import { breakEven, margin, verdict } from '@/lib/model';
import { useApp, type App } from '@/lib/store';
import type { CalcKey } from '@/lib/view';
import { MoneyBox } from '../ui/Money';

const TONES = { buy: 'pos', wait: 'neg', even: 'wrn' } as const;
/** The answer for the numbers on the sliders. Use it only when S.calc is set. */
export function calcOut({ S, V }: App) {
  const c = S.calc!, s = V.snapOf(c.m)!;
  // The sliders always hold a price and a yield, so there is always a margin and a break-even price.
  const perKg = margin(c)!, highest = breakEven(c)!, answer = verdict(perKg)!;
  return {
    s, perKg, highest, answer, tone: TONES[answer],
    month: perKg * s.cap * 1000 * 26, // 26 working days at full capacity
    /** Do the sliders start from this mill's own records? Without them it would be advice about numbers nobody recorded. */
    known: s.terms.paddy != null && s.terms.yield != null && s.terms.sell != null,
  };
}

/** The five numbers. The first three decide most, so they come first. */
const SLIDERS = [
  { key: 'paddy', min: 5000, max: 10000, step: 25 }, { key: 'yield', min: 50, max: 70, step: 0.1 }, { key: 'sell', min: 9000, max: 16000, step: 50 },
  { key: 'proc', min: 0, max: 1500, step: 10 }, { key: 'byp', min: 0, max: 1500, step: 10 },
] as const satisfies readonly { key: CalcKey; min: number; max: number; step: number }[];

export function Sliders() {
  const { S, V, t, f } = useApp();
  const c = S.calc;
  if (!c) return null;
  const mill = V.snapOf(c.m)?.mill;
  const about = t('sliderS')(f.rp(mill?.hpp_per_kg), f.rp(mill?.het_per_kg));
  return SLIDERS.map(({ key, min, max, step }) => {
    const filled = Math.max(0, Math.min(100, ((c[key] - min) / (max - min)) * 100));
    return (
      <div key={key} className="slider">
        <div><label htmlFor={`calc-s-${key}`}>{t('sliderT')[key]}</label><Typed name={key} value={c[key]} /></div>
        <input type="range" id={`calc-s-${key}`} data-k={key} min={min} max={max} step={step} value={c[key]} onChange={(e) => slideCalc(key, +e.currentTarget.value)} style={{ '--p': `${filled}%` } as CSSProperties} />
        <p className="lab">{about[key]}</p>
      </div>
    );
  });
}

/** The same number to type. What is being typed stays as it is until the box is left, also when it is empty for a moment. */
function Typed({ name, value }: { name: CalcKey; value: number }) {
  const { t, f } = useApp();
  const [own, setOwn] = useState<string | null>(null);
  const type = (text: string) => { const v = parseFloat(text.replace(',', '.')); setOwn(text); if (v > 0) slideCalc(name, v); };
  const box = { id: `calc-o-${name}`, 'aria-label': t('sliderT')[name], onBlur: () => setOwn(null) };
  return name === 'yield'
    ? <span className="typed"><input {...box} inputMode="decimal" autoComplete="off" value={own ?? f.fmt(value, 1)} onChange={(e) => type(e.target.value)} />%</span>
    : <span className="typed">Rp<MoneyBox {...box} digits={own ?? String(Math.round(value))} onDigits={type} /></span>;
}
