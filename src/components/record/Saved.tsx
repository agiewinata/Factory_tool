'use client';

// "Saved": what was recorded, what happens next with it, and the receipt to send or print.
import { closeSheet, openSheet, weighTruck } from '@/lib/actions';
import type { SavedRecord } from '@/lib/flow-save';
import { needsPayOk } from '@/lib/model';
import { useApp } from '@/lib/store';
import { PrintButton, WaButton } from '../shared/Receipts';
import Icon from '../ui/Icon';

export default function Saved({ message, kind, receipt, truck }: SavedRecord) {
  const { V, t, f } = useApp();
  const unpaid = kind === 'buy' && !receipt?.r.paid, pays = V.canAt(receipt?.r.mill_id ?? null, 'payFarmer');
  const waits = unpaid && !V.owner && needsPayOk({ ...receipt?.r, net_kg: Number(receipt?.r.gross_kg) - Number(receipt?.r.deduction_kg) }, V.limit);
  const again = () => openSheet({ kind: 'flow', flow: kind });
  return (
    <>
      <div className="sbody">
        <div className="done okc"><Icon name="ok" /><h2>{t('saved')}</h2><p>{message}</p>{unpaid && <p className={waits ? 'wrn' : 'lab'}>{waits ? t('unpaidWaits')(f.rp(V.limit)) : t(pays ? 'unpaidNow' : 'unpaidBoss')}</p>}</div>
        {receipt && <div className="btns two" data-receipt><WaButton {...receipt} /><PrintButton {...receipt} /></div>}
      </div>
      <div className="sfoot">
        {truck && <button className="btn y wide" data-weighnow onClick={() => weighTruck(truck)}>{t('weighNow')}</button>}
        <div className="btns two">
          <button className="btn" data-again onClick={again}>{t('again')[kind]}</button>
          <button className={truck ? 'btn' : 'btn k'} data-close onClick={closeSheet}>{t('doneBtn')}</button>
        </div>
      </div>
    </>
  );
}
