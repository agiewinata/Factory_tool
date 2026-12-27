'use client';

// "Add a mill", for the owner: a row under the mills on the phone, a menu button on the web.
import { useApp } from '@/lib/store';
import { openSheet } from '@/lib/actions';
import Icon from '../ui/Icon';

export default function AddMillButton() {
  const { S, V, t } = useApp();
  if (!V.owner) return null;
  const open = () => openSheet({ kind: 'newmill' });
  if (S.mode === 'web') return <button className="nv" data-newmill onClick={open}><Icon name="plus" />{t('addMill')}</button>;
  return (
    <button className="row addm" data-newmill onClick={open}>
      <span className="plusc"><Icon name="plus" /></span>
      <div className="main"><div className="t">{t('addMill')}</div><div className="s">{t('addMillS')}</div></div>
      <Icon name="chev" className="ico chev" />
    </button>
  );
}
