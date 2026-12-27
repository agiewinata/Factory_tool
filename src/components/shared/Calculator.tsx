'use client';

// The "buy or wait" calculator: the sliders, and the answer that comes out of them.
import type { CSSProperties } from 'react';
import { useApp, type App } from '@/lib/store';
import { slideCalc } from '@/lib/actions';
import { breakEven, margin, verdict } from '@/lib/model';
import type { CalcKey } from '@/lib/view';

/** The answer for the numbers on the sliders. Use it only when S.calc is set. */
export function calcOut({ S, V, t, f, isId }: App) {
  const c = S.calc!, s = V.snapOf(c.m)!;
  // The sliders always hold a price and a yield, so there is always a margin and a break-even price.
  const g = margin(c)!, b = breakEven(c)!;
  const month = g * s.cap * 1000 * 26; // 26 working days at full capacity
  const answer = verdict(g)!;
  const cls = answer === 'buy' ? 'pos' : answer === 'wait' ? 'neg' : 'wrn';
  const p = isId
    ? (g >= 0 ? `Beli selama gabah di bawah ${f.rp(b)}.` : `Rugi ${f.rp(-g)} tiap kg. Tunggu gabah turun ke ${f.rp(b)}, atau naikkan harga jual.`)
    : (g >= 0 ? `Keep buying while paddy stays below ${f.rp(b)}.` : `You lose ${f.rp(-g)} on every kilo. Wait for paddy to drop to ${f.rp(b)}, or raise your selling price.`);
  return { g, b, s, month, v: t(answer), cls, p };
}

interface Slider { key: CalcKey; name: string; min: number; max: number; step: number; show: (v: number) => string; hint: string }

/** The five sliders. `pre` starts their ids: 'pc' on the phone, 'wc' on the web. */
export function Sliders({ pre }: { pre: 'pc' | 'wc' }) {
  const { S, V, t, f, isId } = useApp();
  const c = S.calc;
  if (!c) return null;
  const mill = V.snapOf(c.m)?.mill;
  const sliders: Slider[] = [
    { key: 'paddy', name: t('paddy'), min: 5000, max: 10000, step: 25, show: f.rp, hint: isId ? `HPP pemerintah ${f.rp(mill?.hpp_per_kg)}` : `Government HPP ${f.rp(mill?.hpp_per_kg)}` },
    { key: 'yield', name: t('yield'), min: 50, max: 70, step: 0.1, show: (v) => f.pct(v, 1), hint: isId ? 'Kg beras dari 100 kg gabah' : 'Kilos of rice from 100 kg of paddy' },
    { key: 'sell', name: t('sell'), min: 9000, max: 16000, step: 50, show: f.rp, hint: isId ? `HET beras ${f.rp(mill?.het_per_kg)}` : `Rice retail cap ${f.rp(mill?.het_per_kg)}` },
    { key: 'proc', name: t('proc'), min: 0, max: 1500, step: 10, show: f.rp, hint: isId ? 'Listrik, solar, upah, karung per kg beras' : 'Power, diesel, wages and sacks per kg of rice' },
    { key: 'byp', name: t('byp'), min: 0, max: 1500, step: 10, show: f.rp, hint: isId ? 'Dedak, sekam dan menir, per kg beras' : 'Bran, husk and broken rice, per kg of rice' },
  ];
  return sliders.map(({ key, name, min, max, step, show, hint }) => {
    const filled = Math.max(0, Math.min(100, ((c[key] - min) / (max - min)) * 100));
    return (
      <div key={key} className="slider">
        <label htmlFor={`${pre}-s-${key}`}>{name}<b id={`${pre}-o-${key}`}>{show(c[key])}</b></label>
        <input
          type="range" id={`${pre}-s-${key}`} data-k={key} min={min} max={max} step={step} value={c[key]}
          onChange={(e) => slideCalc(key, +e.currentTarget.value)} style={{ '--p': `${filled}%` } as CSSProperties}
        />
        <div className="h">{hint}</div>
      </div>
    );
  });
}
