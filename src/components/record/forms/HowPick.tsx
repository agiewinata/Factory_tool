'use client';

// "Cash or transfer?" in a form. Only cash counts for the cash box.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import type { How } from '@/lib/types';
import { Tabs } from '../../ui/Layout';

export default function HowPick({ label }: { label: string }) {
  const { t } = useApp();
  const [how, setHow] = useState<How>('cash');
  return (
    <div className="fld">
      <span>{label}</span>
      <Tabs even attr="howpick" value={how} onPick={setHow} items={[['cash', t('hows').cash], ['transfer', t('hows').transfer]]} />
      <input type="hidden" name="how" value={how} />
    </div>
  );
}
