'use client';

// The owner's backup: every record of the company in one Excel file.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import { downloadBackup } from '@/lib/files';

export default function Backup() {
  const { t } = useApp();
  const [working, setWorking] = useState(false);
  const download = async () => {
    setWorking(true);
    await downloadBackup();
    setWorking(false);
  };
  return (
    <div className="set">
      <h2 className="sec">{t('backupT')}</h2>
      <p className="lab">{t('backupS')}</p>
      <button className="pill o" data-backup style={{ width: '100%', marginTop: 10 }} disabled={working} onClick={download}>{working ? t('backupMaking') : t('backupBtn')}</button>
    </div>
  );
}
