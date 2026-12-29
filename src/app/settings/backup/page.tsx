'use client';

// The owner's backup: every record of the company in one Excel file.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import { excel } from '@/lib/files';
import Page from '@/components/ui/Page';

export default function BackupPage() {
  const { t } = useApp();
  const [working, setWorking] = useState(false);
  const download = async () => {
    setWorking(true);
    await excel((x) => x.downloadBackup());
    setWorking(false);
  };
  return (
    <Page name="backup">
      <p className="lab">{t('backupS')}</p>
      <button className="pill o" data-backup style={{ width: '100%', marginTop: 10 }} disabled={working} onClick={download}>{working ? t('backupMaking') : t('backupBtn')}</button>
    </Page>
  );
}
