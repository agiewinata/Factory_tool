'use client';

// An address that does not exist.
import Link from 'next/link';
import { useBase } from '@/lib/store';

export default function NotFound() {
  const { t } = useBase();
  return (
    <div className="page">
      <div className="top"><h1>{t('noPage')}</h1><p className="lab">{t('noPageS')}</p></div>
      <p><Link className="btn k" href="/">{t('pages').home[0]}</Link></p>
    </div>
  );
}
