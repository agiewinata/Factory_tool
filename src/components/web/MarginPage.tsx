'use client';

// The "buy or wait" calculator on a computer: sliders on the left, the answer on the right.
import { pickCalcMill } from '@/lib/actions';
import { useApp } from '@/lib/store';
import { calcOut, Sliders } from '../shared/Calculator';
import { Tabs, WebBar } from '../ui/Layout';

export default function MarginPage() {
  const app = useApp();
  const { S, V, t, f } = app;
  if (!S.calc) return <><WebBar>{t('nMargin')}</WebBar><p className="lab">{t('noData')}</p></>;
  const o = calcOut(app);
  return (
    <>
      <WebBar>{t('nMargin')}</WebBar>
      <div className="wh"><div><h1>{t('mTitle')}</h1><p>{t('mSub')}</p></div></div>
      {V.snaps.length > 1 && <Tabs attr="cm" items={V.snaps.map((s) => [s.id, s.name] as const)} value={S.calc.m} onPick={pickCalcMill} />}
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
          {/* The key makes the word slide in again when the answer changes. */}
          <div key={o.v} className={`verdict big reveal ${o.cls}`} id="wc-v">{o.v}</div>
          <div className={`g ${o.cls}`} id="wc-g">{f.sg(o.g)} / kg</div>
          <p id="wc-p">{o.p}</p>
        </div>
      </div>
    </>
  );
}
