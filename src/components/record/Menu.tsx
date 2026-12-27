'use client';

// "Record what?": everything this person may write down. The things of every hour come first.
import { useState } from 'react';
import { addForms, addKinds, openForm, openSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';
import Choice from './Choice';
import SheetHead from './SheetHead';

const ICONS = { truck: 'truck', buy: 'buy', mill: 'milling', sell: 'sell', expense: 'expenses', advance: 'advances', order: 'orders', cash: 'cash', stock: 'stock' } as const;

export default function Menu() {
  const { t } = useApp();
  const [more, setMore] = useState(false);
  const forms = addForms();
  return (
    <>
      <SheetHead title={t('addT')} />
      <div className="sbody">
        <div className="choices">
          {addKinds().map((k) => <Choice key={k} icon={ICONS[k]} title={t('addKinds')[k][0]} sub={t('addKinds')[k][1]} data={{ 'data-flow': k }} onPick={() => openSheet({ kind: 'flow', flow: k })} />)}
          {more && forms.map((k) => <Choice key={k} icon={ICONS[k as keyof typeof ICONS]} title={t('addKinds')[k as keyof typeof ICONS][0]} data={{ 'data-form-open': k }} onPick={() => openForm(k)} />)}
        </div>
        {forms.length > 0 && !more && <button className="link" data-more onClick={() => setMore(true)}>{t('addMore')}</button>}
      </div>
    </>
  );
}
