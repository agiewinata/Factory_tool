'use client';

// All mills below each other: rice today, the yield and the profit. A tap opens the mill.
import { toneOf } from '@/lib/lines';
import { useApp } from '@/lib/store';
import { Rows } from '../ui/Layout';
import { Row } from '../ui/Row';

export default function MillTable() {
  const { V, t, f } = useApp();
  return (
    <Rows>
      {V.snaps.map((s) => (
        <Row
          key={s.id} title={s.name} to="mill" query={`?id=${s.id}`} data={{ 'data-wmill': s.id }}
          amount={V.money ? f.jt(s.profitToday) : f.kg(s.riceKg)} tone={V.money ? toneOf(s.profitToday) : ''}
          parts={[{ text: t(V.status(s)), tone: STATE[V.status(s)] }, `${f.kg(s.riceKg)} ${t('items').rice.toLowerCase()}`, `${t('yield').toLowerCase()} ${f.pct(s.yieldToday ?? s.terms.yield)}`]}
        />
      ))}
    </Rows>
  );
}
const STATE = { run: 'pos', alert: 'neg', pause: '' } as const;
