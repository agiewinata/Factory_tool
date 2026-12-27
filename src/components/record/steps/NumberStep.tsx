'use client';

// A step that asks one number: the weight, the moisture, the rice that came out, or the price.
// It takes the keys on the screen and the ones of a keyboard; Enter goes on.
import { useEffect } from 'react';
import { num, type NumberKey, type StepProps } from '@/lib/flow';
import { inStore, openOrdersFor, orderPicked, yieldOf } from '@/lib/flow-check';
import { useApp } from '@/lib/store';
import Keypad from './Keypad';

const UNITS: Record<NumberKey, string> = { kg: 'kg', moisture: '%', rice: 'kg', price: 'Rp/kg' };
const KEYS: Record<string, string> = { Backspace: '⌫', Delete: '⌫', '.': ',', ',': ',' };

export default function NumberStep({ flow, s, asked, onKey, onEnter }: StepProps & { asked: NumberKey; onKey: (key: string) => void; onEnter: () => void }) {
  const { t, f } = useApp();
  const question = { kg: flow.kind === 'mill' ? t('paddyKgQ') : t('weight'), moisture: t('moistQ'), rice: t('riceKgQ'), price: t('priceQ') }[asked];
  const typed = flow[asked], decimal = asked === 'moisture', old = flow.suggested.includes(asked);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('[data-close],[data-sback]')) return;
      if (e.key === 'Enter') { e.preventDefault(); onEnter(); return; }
      const key = /^\d$/.test(e.key) ? e.key : KEYS[e.key];
      if (key && (key !== ',' || decimal)) { e.preventDefault(); onKey(key); }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  });
  return (
    <>
      <h2>{question}</h2>
      <div className="readout"><b id="ro" className={old ? 'old' : undefined} aria-live="polite">{!typed ? '0' : decimal ? typed : f.fmt(num(typed))}</b><span>{UNITS[asked]}</span></div>
      <p className="lab"><StepHint flow={flow} s={s} asked={asked} /></p>
      <Keypad decimal={decimal} onKey={onKey} />
    </>
  );
}

/** What helps to see whether the number is right. */
function StepHint({ flow, s, asked }: { flow: StepProps['flow']; s: StepProps['s']; asked: NumberKey }) {
  const app = useApp(), { t, f } = app;
  const { pct, good } = yieldOf(flow, s.terms.yield), usual = flow.kind === 'sell' ? s.terms.sell : s.terms.paddy;
  if (asked === 'rice' && num(flow.rice)) return <>{t('yield')} <b className={good ? 'pos' : 'neg'}>{f.pct(pct)}</b>{s.terms.yield != null && `, ${t('usually')} ${f.pct(s.terms.yield)}`}</>;
  if (asked === 'kg' && flow.kind !== 'buy') {
    const there = Math.round(inStore(flow, s)), open = openOrdersFor(app, flow), order = open.find((o) => o.id === orderPicked(flow, open));
    return <>{order && <>{t('forThisOrder')(f.kilos(order.leftKg))}<br /></>}<span className={num(flow.kg) > there ? 'neg' : undefined}>{t('inStock')(f.kilos(there))}</span></>;
  }
  if (asked === 'price' && flow.price && flow.suggested.includes('price')) return <>{t(app.V.orders.find((o) => o.id === flow.order)?.price_per_kg ? 'priceOrder' : 'priceOld')}</>;
  if (asked === 'price' && usual != null && flow.item === 'rice') return <>{t('usually')} {f.rp(usual)}</>;
  return <>{' '}</>;
}
