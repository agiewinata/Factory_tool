'use client';

// One line to pick: a farmer, a waiting truck, or something to record.
import type { ReactNode } from 'react';
import Icon, { type IconName } from '../ui/Icon';

interface Props { title: ReactNode; sub?: ReactNode; icon?: IconName; /** Left out: a tap opens something, so there is an arrow. */ picked?: boolean; onPick: () => void; data: Record<`data-${string}`, string> }

export default function Choice({ title, sub, icon, picked, onPick, data }: Props) {
  return (
    <button type="button" className="choice" aria-pressed={picked} onClick={onPick} {...data}>
      {picked !== undefined && <span className="rad" />}
      {icon && <Icon name={icon} />}
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {picked === undefined && <Icon name="chev" className="chev" />}
    </button>
  );
}
