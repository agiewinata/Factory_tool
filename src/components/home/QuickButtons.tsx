'use client';

// For the people at the gate and at the mill: the one or two things they record all day, as big buttons.
import { addKinds, openSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';

const ICONS = { truck: 'truck', buy: 'buy', mill: 'milling', sell: 'sell' } as const;

export default function QuickButtons() {
  const { V, t } = useApp(), kinds = addKinds();
  if (V.money || !kinds.length) return null;
  return <div className="btns two">{kinds.map((k) => <button key={k} className="btn y" data-flow={k} onClick={() => openSheet({ kind: 'flow', flow: k })}><Icon name={ICONS[k]} />{t('addKinds')[k][0]}</button>)}</div>;
}
