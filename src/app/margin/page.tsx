'use client';

// The "buy or wait" calculator: slide the numbers, and see whether buying paddy pays.
import { useEffect } from 'react';
import { calcOut, Sliders } from '@/components/shared/Calculator';
import { Empty, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { pickCalcMill } from '@/lib/actions';
import { set, useApp } from '@/lib/store';

export default function MarginPage() {
  const app = useApp();
  const { S, V, t, f } = app;
  // While this page is open the sliders stay where they are, also when new records come in.
  useEffect(() => { set({ calcOpen: true }); return () => set({ calcOpen: false }); }, []);
  if (!S.calc) return <Page name="margin" title={t('mTitle')}><Empty pad={40}>{t('noData')}</Empty></Page>;
  const o = calcOut(app);
  return (
    <Page name="margin" title={t('mTitle')}>
      {V.snaps.length > 1 && <Tabs attr="cm" items={V.snaps.map((s) => [s.id, s.name] as const)} value={S.calc.m} onPick={pickCalcMill} style={{ marginTop: 18 }} />}
      <div className="answer">
        {/* The key makes the word slide in again when it changes. */}
        <div key={o.v} className={`verdict big reveal ${o.cls}`} id="calc-v">{o.v}</div>
        <div className={`g ${o.cls}`} id="calc-g">{f.sg(o.g)} / kg</div>
        <p className="lab" id="calc-p">{o.p}</p>
      </div>
      <Sliders />
      <div className="duo" style={{ borderTop: 0 }}>
        <div><span className="lab">{t('be')}</span><b id="calc-be">{f.rp(o.b)}</b></div>
        <div><span className="lab">{t('month')}</span><b id="calc-mo" className={o.month >= 0 ? 'pos' : 'neg'}>{f.jt(o.month)}</b></div>
      </div>
    </Page>
  );
}
