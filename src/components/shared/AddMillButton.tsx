'use client';

// "Add a mill", for the owner: a row under the mills on the phone. On a computer it is in the menu on the left.
import { useApp } from '@/lib/store';
import { openSheet } from '@/lib/actions';
import Icon from '../ui/Icon';

export default function AddMillButton() {
  const { V, t } = useApp();
  return V.owner && (
    <button className="row addm" data-newmill onClick={() => openSheet({ kind: 'newmill' })}>
      <span className="plusc"><Icon name="plus" /></span>
      <div className="main"><div className="t">{t('addMill')}</div><div className="s">{t('addMillS')}</div></div>
      <Icon name="chev" className="ico chev" />
    </button>
  );
}
