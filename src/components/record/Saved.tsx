'use client';

// "Saved": the tick that draws itself, what was recorded, and the receipt to send or print.
import { useApp } from '@/lib/store';
import { closeSheet } from '@/lib/actions';
import type { SavedRecord } from '@/lib/flow-save';
import { PrintButton, WaButton } from '../shared/Receipts';

export default function Saved({ message, receipt }: SavedRecord) {
  const { t } = useApp();
  return (
    <>
      <div className="grab" />
      <div className="okc">
        <svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="38" /><path d="M26 43l11 11 21-23" /></svg>
        <h2>{t('saved')}</h2><p>{message}</p>
        {receipt && <div data-receipt><WaButton {...receipt} label={t('sendWa')} /><PrintButton {...receipt} label={t('printR')} /></div>}
        <button className="pill o" style={{ width: '100%' }} data-close onClick={closeSheet}>{t('close')}</button>
      </div>
    </>
  );
}
