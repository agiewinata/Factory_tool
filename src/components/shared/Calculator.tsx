'use client';

// The sums of the buying price: the sliders, and the answer that comes out of them.
import type { CSSProperties } from 'react';
import { slideCalc } from '@/lib/actions';
import { breakEven, margin, verdict } from '@/lib/model';
import { useApp, type App } from '@/lib/store';
import type { CalcKey } from '@/lib/view';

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

/** The five sliders. The first three decide most, so they come first. */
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
        <label htmlFor={`calc-s-${key}`}>{t('sliderT')[key]}<b id={`calc-o-${key}`}>{key === 'yield' ? f.pct(c.yield, 1) : f.rp(c[key])}</b></label>
        <input type="range" id={`calc-s-${key}`} data-k={key} min={min} max={max} step={step} value={c[key]} onChange={(e) => slideCalc(key, +e.currentTarget.value)} style={{ '--p': `${filled}%` } as CSSProperties} />
        <p className="lab">{about[key]}</p>
      </div>
    );
  });
}
