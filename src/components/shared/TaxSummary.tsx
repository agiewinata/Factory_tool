'use client';

// This month's tax: the total, what it is made of, and until when to pay.
import { useApp } from '@/lib/store';
import type { TaxItem } from '@/lib/model';
import { Empty } from '../ui/Layout';

const COLORS: Record<TaxItem['key'], string> = { final: 'var(--ink)', pph25: 'var(--ink)', pph21: 'var(--ink3)', pph23: 'var(--grain)', ppn: 'var(--line)' };

export default function TaxSummary() {
  const { V, t, f } = useApp();
  const tax = V.tax;
  if (!tax) return null;
  if (!tax.total && !tax.plan?.final) return <Empty>{t('taxEmpty')}</Empty>;
  return (
    <>
      <div className="e-hd"><span className="e-big">{f.jt(tax.total)}</span><span className="lab">{t('taxEst')(f.monthName(tax.month, tax.year))}</span></div>
      <div className="e-tx" aria-hidden="true">
        {tax.items.filter((i) => i.rp).map((i, k) => <i key={i.key} style={{ width: `${(i.rp / tax.total) * 100}%`, background: COLORS[i.key], animationDelay: `${k * 0.1}s` }} />)}
      </div>
      {tax.items.map((i) => (
        <div key={i.key} className="e-tr">
          <i style={{ background: COLORS[i.key] }} /><span>{t(i.key)}<small>{t(`${i.key}s`)}</small></span><b>{i.rp ? f.jt(i.rp) : 'Rp0'}</b>
        </div>
      ))}
      <div className="e-due">
        <div><b>{t('payBy')(f.dateShort(tax.payBy))}</b><br /><span>{t('reportBy')(f.dateShort(tax.reportBy))}</span></div>
        <strong>{t('daysN')(tax.daysLeft)}</strong>
      </div>
      <p className="e-note">{t('taxNote')}</p>
    </>
  );
}
