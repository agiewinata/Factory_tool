'use client';

// One mill (/mill?id=...): how the rice flows through it, its numbers of today, quality, machines, stock and purchases.
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { FlowDrawing, Machines, MillFigures, MoneyPerKg, Quality, StockOf, TodaysPurchases } from '@/components/shared/MillParts';
import Icon from '@/components/ui/Icon';
import { BackArrow, WebBar } from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { MillState } from '@/components/ui/Row';
import { addKinds, pickCalcMill, toggleAdd } from '@/lib/actions';
import type { MillSnapshot } from '@/lib/model';
import { set, useApp } from '@/lib/store';

export default function MillPage() {
  const { S, V } = useApp();
  const id = useSearchParams().get('id');
  const s = V.snapOf(id) ?? V.snapOf(S.mill);
  // A record that is added from here is for this mill.
  useEffect(() => { if (s) set({ mill: s.id }); }, [s?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  return S.mode === 'phone' ? <OnPhone s={s} /> : <OnComputer s={s} />;
}

function OnPhone({ s }: { s: MillSnapshot }) {
  const { V, t, f, isId } = useApp();
  return (
    <>
      <div className="ptop dhd"><BackArrow from="mill" /><span className="d">{f.fmt(s.cap, 0)} t / {isId ? 'hari' : 'day'}</span></div>
      <h1 className="mt">{s.name}</h1>
      <div className="dstate"><MillState st={V.status(s)} /><span>{t('yield')} {f.pct(s.terms.yield)}</span></div>
      <div style={{ margin: '26px -4px 6px' }}><FlowDrawing s={s} /></div>
      <div className="figs" style={{ borderTop: '1px solid var(--line)', marginTop: 14 }}><MillFigures s={s} /></div>
      <Parts s={s} />
      <div style={{ height: 24 }} />
    </>
  );
}

function OnComputer({ s }: { s: MillSnapshot }) {
  const { V, t, f, isId } = useApp();
  return (
    <>
      <WebBar name="mill">{s.name}</WebBar>
      <div className="wh">
        <div>
          <h1>{s.name}</h1>
          <p style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <MillState st={V.status(s)} /><span>{f.fmt(s.cap, 0)} t / {isId ? 'hari' : 'day'}</span><span>{t('yield')} {f.pct(s.terms.yield)}</span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {/* Opens the calculator with this mill's numbers. */}
          {V.canAt(s.id, 'money') && <PageLink to="margin" className="pill o" data-cmset={s.id} onClick={() => pickCalcMill(s.id)}>{t('decide')}</PageLink>}
          {addKinds(s.id).length > 0 && <button className="pill y" data-add onClick={toggleAdd}><Icon name="plus" />{t('add')}</button>}
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--ink)', padding: '28px 0 18px' }}><FlowDrawing s={s} /></div>
      <div className="wfig" style={{ borderTop: '1px solid var(--line)' }}><MillFigures s={s} /></div>
      <div><Parts s={s} /></div>
    </>
  );
}

/** Below the drawing and the numbers, the same on both. Each part shows only to people whose role may see it. */
const Parts = ({ s }: { s: MillSnapshot }) => <><MoneyPerKg s={s} /><Quality s={s} /><Machines s={s} /><StockOf s={s} /><TodaysPurchases s={s} /></>;
