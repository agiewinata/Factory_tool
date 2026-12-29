'use client';

// "Add a mill", for the owner. It stands under every list of mills.
import { openSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';
import Icon from '../ui/Icon';

export default function AddMill({ className = 'choice' }: { className?: string }) {
  const { V, t } = useApp();
  return V.owner && <button className={className} data-newmill onClick={() => openSheet({ kind: 'newmill' })}><Icon name="plus" /><span>{t('addMill')}</span></button>;
}
