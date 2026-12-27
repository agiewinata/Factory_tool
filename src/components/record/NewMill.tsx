'use client';

// Adding a mill: its name and size, and the first mill's settings and machines to start from.
import { useEffect } from 'react';
import { useApp } from '@/lib/store';
import { addMillLike } from '@/lib/saves';
import { Field, SaveForm } from '../ui/Form';
import Icon from '../ui/Icon';
import { SheetTitle } from './StepHead';

export default function NewMill() {
  const { V, data, t } = useApp();
  const first = V.mills[0];
  const machines = (data.machines || []).filter((m) => m.mill_id === first?.id && !m.deleted_at).length;
  // Straight into the name box, once the sheet is nearly up.
  useEffect(() => {
    const timer = setTimeout(() => document.querySelector<HTMLInputElement>('.sheet.on input[name=name]')?.focus(), 250);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <SheetTitle>{t('addMill')}</SheetTitle>
      <SaveForm name="newmill" onSave={addMillLike} style={{ border: 0, paddingTop: 4 }}>
        <Field label={t('millName')} name="name" required maxLength={80} autoComplete="off" />
        <Field label={t('capT')} name="capacity_t_day" type="number" inputMode="decimal" step="any" min="0.1" max="100000" required value={first?.capacity_t_day ?? 50} />
        {first && (
          <label className="choice" style={{ cursor: 'pointer' }}>
            <input type="checkbox" name="copy" defaultChecked style={{ width: 22, height: 22, accentColor: 'var(--ink)' }} />
            <span style={{ flex: 1 }}>{t('copyFrom')(first.name)}<small>{t('copyWhat')(machines)}</small></span>
          </label>
        )}
        <p className="lab" style={{ margin: '12px 0' }}>{t('addMillHint')}</p>
        <button className="pill y" style={{ width: '100%' }} type="submit"><Icon name="plus" />{t('addMill')}</button>
      </SaveForm>
    </>
  );
}
