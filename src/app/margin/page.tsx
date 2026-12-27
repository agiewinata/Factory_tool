'use client';

// The "buy or wait" calculator: slide the numbers, and see whether buying paddy pays.
import { useEffect } from 'react';
import { calcOut, Sliders } from '@/components/shared/Calculator';
import { Empty, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { pickCalcMill } from '@/lib/actions';
import { set, useApp } from '@/lib/store';

type Result = ReturnType<typeof calcOut>;

export default function MarginPage() {
  const app = useApp();
  const { S, V, t } = app;
  // While this page is open the sliders stay where they are, also when new records come in.
  useEffect(() => { set({ calcOpen: true }); return () => set({ calcOpen: false }); }, []);
  const o = S.calc && calcOut(app);
  return (
    <Page name="margin" title={t('mTitle')} wide>
      {S.calc && V.snaps.length > 1 && <Tabs attr="cm" items={V.snaps.map((s) => [s.id, s.name] as const)} value={S.calc.m} onPick={pickCalcMill} style={{ marginTop: 18 }} />}
      {!o ? <Empty pad={40}>{t('noData')}</Empty> : S.mode === 'phone' ? <OnPhone o={o} /> : <OnComputer o={o} />}
    </Page>
  );
}

/** The answer on top, the sliders below it. */
function OnPhone({ o }: { o: Result }) {
  const { t, f } = useApp();
  return (
    <>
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
    </>
  );
}

/** The sliders on the left, the answer on the right. */
function OnComputer({ o }: { o: Result }) {
  const { t, f } = useApp();
  return (
    <div className="calc">
      <div>
        <Sliders pre="wc" />
        <div className="wfig" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 6 }}>
          <div><span className="lab">{t('be')}</span><b id="wc-be">{f.rp(o.b)}</b></div>
          <div><span className="lab">{t('month')}</span><b id="wc-mo" className={o.month >= 0 ? 'pos' : 'neg'}>{f.jt(o.month)}</b></div>
        </div>
      </div>
      <div className="cres">
        <span className="lab">{t('margin')}, <span id="wc-m">{o.s.name}</span></span>
        <div key={o.v} className={`verdict big reveal ${o.cls}`} id="wc-v">{o.v}</div>
        <div className={`g ${o.cls}`} id="wc-g">{f.sg(o.g)} / kg</div>
        <p id="wc-p">{o.p}</p>
      </div>
    </div>
  );
}
