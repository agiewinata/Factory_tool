'use client';

// "Record what?": the kinds of records this person may add.
import { useApp } from '@/lib/store';
import { addKinds, closeSheet, openSheet } from '@/lib/actions';
import { goTo } from '@/lib/nav';
import Icon from '../ui/Icon';
import { SheetTitle } from './StepHead';

export default function Menu() {
  const { V, t } = useApp();
  const allowed = addKinds();
  const choices = ([
    ['truck', 'truck', t('aTruck'), t('aTruckS')],
    ['buy', 'scale', t('aBuy'), t('aBuyS')],
    ['mill', 'gear', t('aMill'), t('aMillS')],
    ['sell', 'sack', t('aSell'), t('aSellS')],
  ] as const).filter(([kind]) => allowed.includes(kind));
  return (
    <>
      <SheetTitle>{t('addT')}</SheetTitle>
      {choices.map(([kind, icon, title, sub]) => (
        <button key={kind} className="choice" data-flow={kind} onClick={() => openSheet({ kind: 'flow', flow: kind })}>
          <span><Icon name={icon} /></span>
          <span style={{ flex: 1 }}><b style={{ fontWeight: 500 }}>{title}</b><small>{sub}</small></span>
          <Icon name="chev" className="ico chev" />
        </button>
      ))}
      {V.canSee('tollIn') && (
        <button className="choice" data-tollin onClick={() => { closeSheet(); goTo('toll'); }}>
          <span><Icon name="swap" /></span>
          <span style={{ flex: 1 }}><b style={{ fontWeight: 500 }}>{t('aToll')}</b><small>{t('aTollS')}</small></span>
          <Icon name="chev" className="ico chev" />
        </button>
      )}
    </>
  );
}
