'use client';

// One mill on a computer: how the rice flows through it, its numbers of today, stock, purchases and machines.
import { addKinds, goWeb, pickCalcMill, toggleAdd } from '@/lib/actions';
import { useApp } from '@/lib/store';
import { FlowDrawing, Machines, MillFigures, MoneyPerKg, Quality, StockOf, TodaysPurchases } from '../shared/MillParts';
import Icon from '../ui/Icon';
import { WebBar } from '../ui/Layout';
import { MillState } from '../ui/Row';

export default function MillPage() {
  const { S, V, t, f, isId } = useApp();
  const s = V.snapOf(S.mill);
  if (!s) return null;
  /** "Buy or wait?" opens the calculator with this mill's numbers. */
  const decide = () => { pickCalcMill(s.id); goWeb('margin'); };
  return (
    <>
      <WebBar>{s.name}</WebBar>
      <div className="wh">
        <div>
          <h1>{s.name}</h1>
          <p style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <MillState st={V.status(s)} /><span>{f.fmt(s.cap, 0)} t / {isId ? 'hari' : 'day'}</span><span>{t('yield')} {f.pct(s.terms.yield)}</span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {V.canAt(s.id, 'money') && <button className="pill o" data-cmset={s.id} onClick={decide}>{t('decide')}</button>}
          {addKinds(s.id).length > 0 && <button className="pill y" data-add onClick={toggleAdd}><Icon name="plus" />{t('add')}</button>}
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--ink)', padding: '28px 0 18px' }}><FlowDrawing s={s} /></div>
      <div className="wfig" style={{ borderTop: '1px solid var(--line)' }}><MillFigures s={s} /></div>
      <div className="dg">
        <div><MoneyPerKg s={s} /><StockOf s={s} /><TodaysPurchases s={s} /></div>
        <div><Quality s={s} /><Machines s={s} /></div>
      </div>
    </>
  );
}
