'use client';

// The "buy or wait" calculator on the phone: the answer on top, the sliders below it.
import { useApp } from '@/lib/store';
import { pickCalcMill } from '@/lib/actions';
import { Empty, Tabs } from '../ui/Layout';
import { calcOut, Sliders } from '../shared/Calculator';

export default function MarginScreen() {
  const app = useApp();
  const { S, V, t, f } = app;
  if (!S.calc) return <Empty pad={40}>{t('noData')}</Empty>;
  const o = calcOut(app);
  return (
    <>
      <div className="ptop"><span className="d">{f.dateLong(V.day)}</span></div>
      <h1 className="ttl">{t('mTitle')}</h1>
      <p className="lab" style={{ fontSize: 16, maxWidth: '32ch' }}>{t('mSub')}</p>
      {V.snaps.length > 1 && <Tabs attr="cm" items={V.snaps.map((s) => [s.id, s.name] as const)} value={S.calc.m} onPick={pickCalcMill} style={{ marginTop: 18 }} />}
      <div style={{ padding: '26px 0 18px', borderBottom: '1px solid var(--line)' }}>
        {/* The key makes the word slide in again when it changes. */}
        <div key={o.v} className={`verdict big reveal ${o.cls}`} id="pc-v">{o.v}</div>
        <div className={`g ${o.cls}`} id="pc-g" style={{ fontSize: 26, letterSpacing: '-.03em', marginTop: 10 }}>{f.sg(o.g)} / kg</div>
        <p className="lab" id="pc-p" style={{ fontSize: 15.5, marginTop: 6 }}>{o.p}</p>
      </div>
      <Sliders pre="pc" />
      <div className="duo" style={{ borderTop: 0 }}>
        <div><span className="lab">{t('be')}</span><b id="pc-be">{f.rp(o.b)}</b></div>
        <div><span className="lab">{t('month')}</span><b id="pc-mo" className={o.month >= 0 ? 'pos' : 'neg'}>{f.jt(o.month)}</b></div>
      </div>
      <div style={{ height: 24 }} />
    </>
  );
}
