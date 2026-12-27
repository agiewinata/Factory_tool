'use client';

// Everything that needs a look, on a computer.
import { useApp } from '@/lib/store';
import AlertList from '../shared/AlertList';
import { WebBar } from '../ui/Layout';

export default function AlertsPage() {
  const { t } = useApp();
  return (
    <>
      <WebBar>{t('aTitle')}</WebBar>
      <div className="wh"><div><h1>{t('aTitle')}</h1><p>{t('aSub')}</p></div></div>
      <div className="alist" style={{ maxWidth: 760, borderTop: '1px solid var(--ink)' }}><AlertList /></div>
    </>
  );
}
