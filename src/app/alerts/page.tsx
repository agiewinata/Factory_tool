'use client';

// Everything that needs a look, the most urgent on top.
import AlertList from '@/components/shared/AlertList';
import Page from '@/components/ui/Page';
import { useApp } from '@/lib/store';

export default function AlertsPage() {
  const { S } = useApp();
  return (
    <Page name="alerts">
      {S.mode === 'phone' ? <AlertList /> : <div className="alist" style={{ borderTop: '1px solid var(--ink)' }}><AlertList /></div>}
    </Page>
  );
}
