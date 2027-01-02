'use client';

// A step that asks one number: the weight, the moisture, the rice that came out, or the price.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import { num, typeKey, type NumberKey, type StepProps } from '@/lib/flow';
import { yieldOf } from '@/lib/flow-check';
import ScalePick, { useScale } from '../shared/ScalePick';
import Keypad from './Keypad';

const UNITS: Record<NumberKey, string> = { kg: 'kg', moisture: '%', rice: 'kg', price: 'Rp/kg' };

export default function NumberStep({ flow, s, change, asked }: StepProps & { asked: NumberKey }) {
  const { t, f } = useApp();
  const hasScale = useScale() && flow.kind === 'buy' && asked === 'kg';
  const [taps, setTaps] = useState(0); // a new key per tap, so the number gives its little jump again
  const question = { kg: flow.kind === 'mill' ? t('paddyKg') : t('weight'), moisture: t('moistQ'), rice: t('riceKg'), price: t('priceQ') }[asked];
  const typed = flow[asked], decimal = asked === 'moisture';
  return (
    <>
      <h2>{question}</h2>
      <div className="readout"><b key={taps} id="ro" className={taps && !flow.err ? 'stamp' : undefined}>{!typed ? '0' : decimal ? typed : f.fmt(num(typed))}</b><span>{UNITS[asked]}</span></div>
      {hasScale && (flow.reading ? <p className="lab" style={{ margin: '10px 0 0' }}>{t('weighedScale')}</p> : <ScalePick onWeight={(w) => change({ kg: String(w.kg).replace('.', ','), reading: w.reading, tare: w.tare })} />)}
      <Keypad decimal={decimal} onKey={(k) => { change(typeKey(flow, k)); setTaps(taps + 1); }} />
      {asked === 'rice' && <YieldHint flow={flow} usual={s.terms.yield} />}
      {asked === 'kg' && flow.kind === 'sell' && <p className="lab" style={HINT}>{t('stock')}: {f.tn(s.stock[flow.item])}</p>}
    </>
  );
}

const HINT = { margin: '-4px 0 14px', fontSize: 15 };
/** The yield while the rice is being typed, next to what this mill usually gets. */
function YieldHint({ flow, usual }: { flow: StepProps['flow']; usual: number | null }) {
  const { t, f } = useApp();
  const { pct, good } = yieldOf(flow, usual);
  return (
    <p className="lab" style={HINT}>
      {t('yield')} <b className={good ? 'pos' : 'neg'} style={{ fontWeight: 500 }}>{f.pct(pct)}</b>{usual != null && ` · ${t('usually')} ${f.pct(usual)}`}
    </p>
  );
}
