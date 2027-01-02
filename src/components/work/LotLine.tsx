'use client';

// One lot of somebody's paddy in a list: whose it is, and the next thing to do with it.
import type { LotRow, LotState } from '@/lib/model';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';
import PageLink from '../ui/PageLink';
import { Waiting } from '../ui/Row';

const COLOR: Record<LotState, string> = { terms: 'wrn', mill: '', hand: 'wrn', pay: 'wrn', done: 'pos' };
export function LotState({ lot }: { lot: LotRow }) {
  return <span className={COLOR[lot.state]}>{useApp().t('lotStates')[lot.state]}</span>;
}

export function LotLine({ lot, named = true }: { lot: LotRow; named?: boolean }) {
  const { V, t, f } = useApp(), day = f.dateShort(f.dayOf(lot.created_at));
  const left = { terms: lot.left.paddy, mill: lot.left.paddy, hand: lot.left.rice, pay: 0, done: 0 }[lot.state];
  return (
    <PageLink to="toll" query={`?id=${lot.id}`} className="row" data-lot={lot.id}>
      <div className="main">
        <div className="t">{named ? lot.who : lot.code ?? day}</div>
        <div className="s"><LotState lot={lot} /><span>· {named && lot.code ? `${lot.code} · ` : ''}{day}</span><Waiting r={lot} /></div>
      </div>
      <div className="r">
        {lot.state === 'pay' && V.money ? f.jt(lot.feeLeft) : `${f.fmt(left || Number(lot.paddy_kg))} kg`}
        <small>{lot.state === 'hand' ? t('items').rice : lot.state === 'pay' ? t('lotFee') : t('items').paddy}</small>
      </div>
      <Icon name="chev" className="ico chev" />
    </PageLink>
  );
}
