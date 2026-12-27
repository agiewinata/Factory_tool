'use client';

// "Cash or transfer?" in a form. Only cash counts for the cash box.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import type { How } from '@/lib/types';
import { Tabs } from '../../ui/Layout';
import CashNote from '../CashNote';

/** `out`: this much money goes out, from this mill. */
export default function HowPick({ label, start = 'cash', out }: { label: string; start?: How; out?: { amount: number; mill?: string } }) {
  const { t } = useApp();
  const [how, setHow] = useState<How>(start);
  return (
    <div className="fld">
      <span>{label}</span>
      <Tabs even attr="howpick" value={how} onPick={setHow} items={[['cash', t('hows').cash], ['transfer', t('hows').transfer]]} />
      <input type="hidden" name="how" value={how} />
      {out && <CashNote {...out} how={how} />}
    </div>
  );
}
