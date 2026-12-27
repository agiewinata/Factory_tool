'use client';

// Paying a farmer, or getting paid by a buyer: how much, in cash or by transfer, and then the button that says what will happen.
// Less than everything is fine: the rest stays open.
import { useState } from 'react';
import { closeSheet, errMsg, toast } from '@/lib/actions';
import * as M from '@/lib/model';
import { pay } from '@/lib/saves';
import { useApp } from '@/lib/store';
import type { How, Id } from '@/lib/types';
import { Facts, Note, Tabs } from '../ui/Layout';
import { MoneyBox } from '../ui/Money';
import SheetHead from './SheetHead';

/** `left`: how many of this farmer's receipts are not in it, because they wait for the owner. */
export default function PaySheet({ side, ids, left = 0 }: { side: 'buy' | 'sell'; ids: Id[]; left?: number }) {
  const { V, data, t, f } = useApp();
  // As they were when the sheet opened: once they are paid they leave the list.
  const [rows] = useState(() => (side === 'buy' ? V.owed?.farmers : V.owed?.buyers)?.rows.filter((r) => ids.includes(r.id)) ?? []);
  const all = rows.reduce((sum, r) => sum + r.payable, 0);
  const [digits, setDigits] = useState(String(all));
  const [how, setHow] = useState<How | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = Number(digits), rest = all - amount;
  const name = side === 'buy' ? V.farmerName(rows[0]?.farmer_id) : data.buyers.find((b) => b.id === rows[0]?.buyer_id)?.name || '–';
  const boss = V.canAt(rows[0]?.mill_id ?? null, 'hide'); // the same people may take a payment back
  const box = V.canSee('cashCount') && side === 'buy' && how === 'cash' && M.cashSince(data, rows[0]?.mill_id, '9');

  const save = async () => {
    if (busy) return;
    const wrong = !(amount > 0) ? t('mustPos') : rest < 0 ? t('payTooMuch')(f.rp(all)) : !how && t('payHowFirst');
    if (wrong || !how) { setError(wrong || ''); return; }
    setBusy(true);
    try {
      const undo = await pay(side, rows, amount, how);
      closeSheet();
      toast(rest ? t('paidPartOk')(f.rp(rest)) : t('paidOk'), boss ? undo : undefined);
    } catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return (
    <>
      <SheetHead title={t(side === 'buy' ? 'payFarmer' : 'getPaid')} />
      <div className="sbody" data-payform>
        <Facts rows={[
          { label: t(side === 'buy' ? 'farmer' : 'buyer'), value: name },
          rows.length > 1 && { label: t('receiptsL'), value: t('nRec')(rows.length), note: t('oldestFirst') },
          { label: t('stillOpen'), value: f.rp(all), sum: true },
        ]} />
        {left > 0 && <p className="lab" data-left>{t('payLeftOut')(left)}</p>}
        <label className="fld">
          <span>{t(side === 'buy' ? 'payHowMuch' : 'getHowMuch')}</span>
          <MoneyBox name="amount_rp" digits={digits} onDigits={(d) => { setDigits(d); setError(''); }} aria-invalid={error && how ? true : undefined} />
          <small>{rest > 0 && amount > 0 ? t('restStays')(f.rp(rest)) : f.spoken(amount)}</small>
        </label>
        <div className="fld">
          <span>{t(side === 'buy' ? 'payHowQ' : 'getHowQ')}</span>
          <Tabs even attr="how" value={how ?? ''} onPick={(k) => { setHow(k as How); setError(''); }} items={[['cash', t('hows').cash], ['transfer', t('hows').transfer]] as const} />
        </div>
        {box && amount > box.expected && <Note tone="warn" icon="warning">{t('cashTooLow')}</Note>}
      </div>
      <div className="sfoot">
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn k wide" data-paynow disabled={busy} onClick={save}>{t(side === 'buy' ? 'payNow' : 'getNow')(f.rp(amount))}</button>
      </div>
    </>
  );
}
