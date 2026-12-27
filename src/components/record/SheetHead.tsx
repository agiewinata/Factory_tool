'use client';

// The top of the sheet: what it is, the way back when there is one, and the cross. It stays in view while the rest scrolls.
import type { ReactNode } from 'react';
import { leaveSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';

export default function SheetHead({ title, onBack }: { title: ReactNode; onBack?: () => void }) {
  const { t } = useApp();
  return (
    <div className="shead">
      {onBack && <button className="iconbtn" data-sback onClick={onBack} aria-label={t('back')}><Icon name="back" /></button>}
      {typeof title === 'string' ? <h2>{title}</h2> : title}
      <button className="iconbtn" data-close onClick={leaveSheet} aria-label={t('close')}><Icon name="x" /></button>
    </div>
  );
}
