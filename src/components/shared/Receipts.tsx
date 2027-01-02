'use client';

// Buttons that send or print something: a receipt or the daily report.
import { useState } from 'react';
import { useApp } from '@/lib/store';
import { printReceipt, printText, receiptLink, reportLink, type ReceiptKind, type ReceiptRecord } from '@/lib/files';
import { canPrint } from '@/lib/printer';
import { waLink } from '@/lib/receipt';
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
/** The same two buttons for any other text: a handover, a quality sheet, a reminder. */
export function SendText({ text, phone, label = '', onSend }: { text: string; phone?: string | null; label?: string; onSend?: () => void }) {
  const { t } = useApp();
  return <a className={`wa${label ? ' pill o' : ''}`} href={waLink(phone, text)} target="_blank" rel="noopener" onClick={onSend} aria-label={label || t('sendWa')}><Icon name="wa" />{label}</a>;
}
export function PrintText({ text }: { text: string }) {
  const { t } = useApp();
  return canPrint() && <button className="wa" onClick={() => printText(() => text)} aria-label={t('printR')}><Icon name="printer" /></button>;
}
/** Sends today's totals on WhatsApp. */
export function ReportButton() {
  const app = useApp();
  if (!app.V.canSee('report')) return null;
  return <a className="pill o" href={reportLink(app)} target="_blank" rel="noopener" data-report style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icon name="wa" />{app.t('reportBtn')}</a>;
}
