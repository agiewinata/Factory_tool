'use client';

// Everything that needs a look, the worst on top.
import { useApp } from '@/lib/store';
import AlertList from '../shared/AlertList';

export default function AlertsScreen() {
  const { V, t, f } = useApp();
  return (
    <>
      <div className="ptop"><span className="d">{f.dateLong(V.day)}</span></div>
      <h1 className="ttl">{t('aTitle')}</h1>
      <p className="lab" style={{ fontSize: 16, marginBottom: 8 }}>{t('aSub')}</p>
      <AlertList />
    </>
  );
}
