'use client';

// The owner's backup: every record of the company in one Excel file.
import { useState } from 'react';
import Icon from '@/components/ui/Icon';
import Page from '@/components/ui/Page';
import { downloadBackup } from '@/lib/files';
import { useApp } from '@/lib/store';

export default function BackupPage() {
  const { t } = useApp();
  const [working, setWorking] = useState(false);
  const download = async () => {
    setWorking(true);
    await downloadBackup();
    setWorking(false);
  };
  return <Page name="backup" sub={t('backupS')} actions={<button className="btn k" data-backup disabled={working} onClick={download}><Icon name="backup" />{working ? t('backupMaking') : t('backupBtn')}</button>}>{null}</Page>;
}
