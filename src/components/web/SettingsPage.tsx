'use client';

// Settings on a computer: the same settings as on the phone, in a narrower column.
import { useApp } from '@/lib/store';
import Settings from '../shared/Settings';
import { WebBar } from '../ui/Layout';
import { PendingBar } from '../ui/Row';

export default function SettingsPage() {
  const { S, t } = useApp();
  return (
    <>
      <WebBar>{t('settings')}</WebBar>
      <div className="wh"><div><h1>{t('settings')}</h1><p>{S.email}</p></div></div>
      <PendingBar />
      <div style={{ maxWidth: 640 }}><Settings /></div>
    </>
  );
}
