'use client';

// Paying a farmer, or getting paid by a buyer: how much, and in cash or by transfer. Less than everything is fine: the rest stays open.
import { useState } from 'react';
import { closeSheet, errMsg, toast } from '@/lib/actions';
import * as M from '@/lib/model';
import { pay, unpay } from '@/lib/saves';
import { useApp } from '@/lib/store';
import type { How, Id } from '@/lib/types';
import { Facts } from '../ui/Layout';
import { MoneyBox } from '../ui/Money';
import SheetHead from './SheetHead';

export default function PaySheet({ side, ids }: { side: 'buy' | 'sell'; ids: Id[] }) {
  const { V, data, t, f } = useApp();
  // As they were when the sheet opened: once they are paid they leave the list.
  const [rows] = useState(() => (side === 'buy' ? V.owed?.farmers : V.owed?.buyers)?.rows.filter((r) => ids.includes(r.id)) ?? []);
  const all = rows.reduce((sum, r) => sum + r.payable, 0);
  const [digits, setDigits] = useState(String(all));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = Number(digits), rest = all - amount;
  const name = side === 'buy' ? V.farmerName(rows[0]?.farmer_id) : data.buyers.find((b) => b.id === rows[0]?.buyer_id)?.name || '–';

  const save = async (how: How) => {
    if (busy) return;
    if (!(amount > 0)) { setError(t('mustPos')); return; }
    if (rest < 0) { setError(t('payTooMuch')(f.rp(all))); return; }
    setBusy(true);
    try {
      await pay(side, rows, amount, how);
      closeSheet();
      toast(rest ? t('paidPartOk')(f.rp(rest)) : t('paidOk'), !rest && rows.length === 1 && !rows[0].got ? () => unpay(side, rows[0].id) : undefined);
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
        <label className="fld">
          <span>{t(side === 'buy' ? 'payHowMuch' : 'getHowMuch')}</span>
          <MoneyBox name="amount_rp" digits={digits} onDigits={(d) => { setDigits(d); setError(''); }} aria-invalid={error ? true : undefined} />
          <small>{rest > 0 && amount > 0 ? t('restStays')(f.rp(rest)) : f.spoken(amount)}</small>
        </label>
        <p className="err" role="alert">{error}</p>
        <h2>{t(side === 'buy' ? 'payHowQ' : 'getHowQ')}</h2>
        <div className="btns two">
          <button className="btn k" data-how="cash" disabled={busy} onClick={() => save('cash')}>{t('hows').cash}</button>
          <button className="btn k" data-how="transfer" disabled={busy} onClick={() => save('transfer')}>{t('hows').transfer}</button>
        </div>
      </div>
    </>
  );
}
