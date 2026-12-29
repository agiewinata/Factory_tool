'use client';

// Buttons that send or print something: a receipt, the daily report, a scale photo.
import { useState } from 'react';
import { set, useApp } from '@/lib/store';
import { printReceipt, receiptLink, reportLink, type ReceiptKind, type ReceiptRecord } from '@/lib/files';
import { canPrint } from '@/lib/printer';
import Icon from '../ui/Icon';

/** Sends the receipt on WhatsApp. With `label` it is a wide button, otherwise a small round one. */
export function WaButton({ kind, r, label = '' }: { kind: ReceiptKind; r: ReceiptRecord; label?: string }) {
  const app = useApp();
  return <a className={`wa${label ? ' pill o' : ''}`} href={receiptLink(app, kind, r)} target="_blank" rel="noopener" aria-label={app.t('sendWa')}><Icon name="wa" />{label}</a>;
}
/** Prints the receipt; only shows where the browser can reach a Bluetooth printer. */
export function PrintButton({ kind, r, label = '' }: { kind: ReceiptKind; r: ReceiptRecord; label?: string }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  if (!canPrint()) return null;
  const print = async () => { setBusy(true); await printReceipt(kind, r); setBusy(false); };
  return <button className={`wa${label ? ' pill o' : ''}`} data-print={`${kind}:${r.id}`} disabled={busy} onClick={print} aria-label={t('printR')}><Icon name="printer" />{label}</button>;
}
/** Sends today's totals on WhatsApp. */
export function ReportButton() {
  const app = useApp();
  if (!app.V.canSee('report')) return null;
  return <a className="pill o" href={reportLink(app)} target="_blank" rel="noopener" data-report style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icon name="wa" />{app.t('reportBtn')}</a>;
}
/** Opens the scale photo of a purchase, when it has one. */
export function PhotoButton({ r }: { r: { id?: string; photo?: string | null; _photo?: string } }) {
  const { t } = useApp();
  if (!r.id || !(r.photo || r._photo)) return null;
  return <button className="wa" data-photo={r.photo || ''} data-photoid={r.id} onClick={() => set({ photo: { path: r.photo || '', id: r.id! } })} aria-label={t('photoBtn')}><Icon name="camera" /></button>;
}
