'use client';

// What to pay for paddy: the highest price that still leaves no loss, worked out from the numbers on the sliders.
import { useEffect } from 'react';
import { calcOut, Sliders } from '@/components/shared/Calculator';
import PriceChart from '@/components/shared/PriceChart';
import { Empty, Facts, Lead, Note, Section, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { pickCalcMill } from '@/lib/actions';
import { set, useApp } from '@/lib/store';

export default function MarginPage() {
  const app = useApp(), { S, V, t, f } = app;
  // While this page is open the sliders stay where they are, also when new records come in.
  useEffect(() => { set({ calcOpen: true }); return () => set({ calcOpen: false }); }, []);
  if (!S.calc) return <Page name="margin"><Empty>{t('noData')}</Empty></Page>;
  const o = calcOut(app), perKg = f.rp(Math.abs(o.perKg));
  return (
    <Page name="margin">
      {V.snaps.length > 1 && <Tabs attr="cm" items={V.snaps.map((s) => [s.id, s.name] as const)} value={S.calc.m} onPick={pickCalcMill} />}
      {!o.known && <Note tone="warn" icon="warning"><p>{t('calcExample')}</p></Note>}
      <Lead id="calc-be" label={t(o.known ? 'maxPrice' : 'maxPriceEg')} value={f.rp(o.highest)} note={t(o.known ? 'maxPriceS' : 'maxPriceEgS')} />
      <Facts rows={[
        { label: t('withPrice')(f.rp(S.calc.paddy)), value: `${perKg} / kg`, id: 'calc-g', tone: o.tone, note: o.perKg < 0 ? t('lossPerKg') : t('profitPerKg') },
        { label: t('monthFull'), value: f.jt(o.month), id: 'calc-mo', tone: o.month < 0 ? 'neg' : '' },
      ]} />
      {o.known && <p className={`sec ${o.tone}`} id="calc-v"><b>{t('advice')[o.answer](f.rp(o.highest))}</b></p>}
      <Section title={t('changeNumbers')}><Sliders /></Section>
      <Section title={t('price30')}><PriceChart /></Section>
    </Page>
  );
}
