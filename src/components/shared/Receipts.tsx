'use client';

// Buttons that send or print something: a receipt, the daily report, a scale photo.
import { useState } from 'react';
import { printReceipt, receiptLink, reportLink, type ReceiptKind, type ReceiptRecord } from '@/lib/files';
import { canPrint } from '@/lib/printer';
import { set, useApp } from '@/lib/store';
import Icon from '../ui/Icon';

/** Sends the receipt on WhatsApp, to the number of the farmer or buyer when it is known. */
export function WaButton({ kind, r }: { kind: ReceiptKind; r: ReceiptRecord }) {
  const app = useApp();
  return <a className="btn wa" href={receiptLink(app, kind, r)} target="_blank" rel="noopener"><Icon name="wa" />{app.t('sendWa')}</a>;
}
/** Prints the receipt; only shows where the browser can reach a Bluetooth printer. */
export function PrintButton({ kind, r }: { kind: ReceiptKind; r: ReceiptRecord }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  if (!canPrint()) return null;
  const print = async () => { setBusy(true); await printReceipt(kind, r); setBusy(false); };
  return <button className="btn" data-print={`${kind}:${r.id}`} disabled={busy} onClick={print}><Icon name="printer" />{t('printR')}</button>;
}
/** Sends today's totals on WhatsApp. */
export function ReportButton() {
  const app = useApp();
  if (!app.V.canSee('report')) return null;
  return <a className="btn" href={reportLink(app)} target="_blank" rel="noopener" data-report><Icon name="wa" />{app.t('reportBtn')}</a>;
}
/** Opens the scale photo of a purchase, when it has one. */
export function PhotoButton({ r }: { r: { id?: string; photo?: string | null; _photo?: string } }) {
  const { t } = useApp();
  if (!r.id || !(r.photo || r._photo)) return null;
  return <button className="btn" data-photo={r.photo || ''} data-photoid={r.id} onClick={() => set({ photo: { path: r.photo || '', id: r.id! } })}><Icon name="photo" />{t('photoSee')}</button>;
}
