'use client';

// The parts of a mill's page. Each shows only to people whose role may see it.
import { clock, dayKey, type MachineState, type MillSnapshot } from '@/lib/model';
import { markServiced } from '@/lib/saves';
import { toneOf } from '@/lib/lines';
import { useApp } from '@/lib/store';
import { Empty, Facts, Hint, Rows, Section } from '../ui/Layout';
import { Row } from '../ui/Row';

/** Today in numbers. */
export function MillToday({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp(), money = V.canAt(s.id, 'money');
  return (
    <Facts rows={[
      (money || V.canAt(s.id, 'buy')) && { label: t('paddyInL'), value: f.kilos(Math.round(s.paddyInKg)) },
      { label: t('riceOutL'), value: f.kilos(Math.round(s.riceKg)), note: t('ofCap')(f.fmt(s.cap, 0)) },
      { label: t('yieldTodayL'), value: f.pct(s.yieldToday), note: t('yield30')(f.pct(s.terms.yield)) },
      money && { label: t('shippedL'), value: f.kilos(Math.round(s.shippedKg)) },
      money && { label: t('profitToday'), value: f.jt(s.profitToday), tone: toneOf(s.profitToday), sum: true },
    ]} />
  );
}

/** Where the money of one kg of rice goes, and what is left. */
export function MoneyPerKg({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp();
  if (!V.canAt(s.id, 'money')) return null;
  const { terms: c, margin } = s;
  return (
    <Section title={t('moneyKg')}>
      {margin == null ? <Empty>{t('moneyKgNone')}</Empty> : (
        <>
          <Facts rows={[
            { label: t('sellL'), value: f.rp(c.sell) },
            { label: t('bypL'), value: '+' + f.rp(c.byp) },
            { label: t('paddyL'), value: '−' + f.rp(c.paddy! / (c.yield! / 100)), note: t('paddyLS')(f.rp(c.paddy), f.pct(c.yield)) },
            { label: t('procL'), value: '−' + f.rp(c.proc) },
            { label: margin >= 0 ? t('profitW') : t('lossW'), value: f.rp(margin), tone: toneOf(margin), sum: true },
          ]} />
          <CostNote s={s} />
        </>
      )}
    </Section>
  );
}
/** Which milling cost the sums use: the real one from the expenses, or the one typed in the settings. */
export function CostNote({ s }: { s: MillSnapshot }) {
  const { t, f } = useApp(), { proc, procReal, costDays } = s.terms;
  return <Hint>{procReal ? t('costReal')(f.rp(proc)) : `${t('costTyped')(f.rp(proc))} ${t('costSoon')(costDays)}`}</Hint>;
}

/** Whole and broken grains of the last milling result that was checked, against their target. */
export function Quality({ s }: { s: MillSnapshot }) {
  const { V, t, f } = useApp(), q = s.quality;
  if (!V.canAt(s.id, 'stock') || !q) return null;
  const head = q.head_rice_pct, broken = q.broken_pct;
  return (
    <Section title={t('quality')}>
      <Facts rows={[
        head != null && { label: t('qHead'), value: f.pct(Number(head)), note: t('qTarget'), tone: Number(head) < 80 ? 'neg' : '' },
        broken != null && { label: t('qBroken'), value: f.pct(Number(broken)), note: t('qLimit'), tone: Number(broken) > 20 ? 'neg' : '' },
      ]} />
      <Hint>{t('qFrom')(`${f.dateShort(dayKey(q.created_at))} ${clock(q.created_at)}`)}</Hint>
    </Section>
  );
}

const LOOK = { due: { tone: 'neg', word: 'machDue' }, soon: { tone: 'wrn', word: 'machSoon' }, ok: { tone: '', word: 'machOk' } } as const satisfies Record<MachineState['state'], unknown>;
/** The machines of a mill, each with the days since its last service. */
export function MachinesOf({ s }: { s: MillSnapshot }) {
  const { V, t } = useApp(), may = V.canAt(s.id, 'service');
  if (!s.machines.length) return null;
  return (
    <Section title={t('machines')}>
      <Rows>
        {s.machines.map((m) => (
          <Row key={m.id} title={m.name} amount={t(LOOK[m.state].word)} tone={LOOK[m.state].tone} parts={[t('machLast')(m.since), t('machEvery')(m.every)]}>
            {may && m.since > 0 && <button className="btn" data-svc={m.id} onClick={() => markServiced(m.id)}>{t('serviced')}</button>}
          </Row>
        ))}
      </Rows>
    </Section>
  );
}
