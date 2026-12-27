'use client';

// One mill on the phone: the paddy on its way to rice, then every part this person may see.
import { useApp } from '@/lib/store';
import { goBack } from '@/lib/actions';
import Icon from '../ui/Icon';
import { MillState } from '../ui/Row';
import { FlowDrawing, Machines, MillFigures, MoneyPerKg, Quality, StockOf, TodaysPurchases } from '../shared/MillParts';

export default function MillScreen() {
  const { S, V, t, f, isId } = useApp();
  const s = V.snapOf(S.mill);
  if (!s) return null;
  return (
    <>
      <div className="ptop dhd">
        <button className="back" data-back onClick={goBack} aria-label={isId ? 'Kembali' : 'Back'}><Icon name="back" /></button>
        <span className="d">{f.fmt(s.cap, 0)} t / {isId ? 'hari' : 'day'}</span>
      </div>
      <h1 className="mt">{s.name}</h1>
      <div className="dstate"><MillState st={V.status(s)} /><span>{t('yield')} {f.pct(s.terms.yield)}</span></div>
      <div style={{ margin: '26px -4px 6px' }}><FlowDrawing s={s} /></div>
      <div className="figs" style={{ borderTop: '1px solid var(--line)', marginTop: 14 }}><MillFigures s={s} /></div>
      <MoneyPerKg s={s} />
      <Quality s={s} />
      <Machines s={s} />
      <StockOf s={s} />
      <TodaysPurchases s={s} />
      <div style={{ height: 24 }} />
    </>
  );
}
