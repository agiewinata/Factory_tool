'use client';

// Profit: what the rice of a period was worth, what it cost, and what is left, with a calendar of the days.
import { useMemo } from 'react';
import ProfitMonth from '@/components/shared/ProfitMonth';
import { Empty, Facts, Hint, Lead, Rows, Section, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { toneOf } from '@/lib/lines';
import { set, useApp } from '@/lib/store';

const PERIODS = ['today', 'week', 'month', 'lastMonth'] as const;

export default function ProfitPage() {
  const { S, V, data, t, f } = useApp();
  const period = S.profitPeriod;
  const { from, to } = period === 'today' ? { from: V.day, to: V.day } : M.periodDays(period, V.now);
  // Every day of the period at the prices of that time, for all mills and for each.
  const { all, per } = useMemo(() => {
    const each = V.mills.map((mill) => ({ mill, sum: M.profitReport(data, [mill], from, to) }));
    return { all: M.profitReport(data, V.mills, from, to), per: each };
  }, [data, V.mills, from, to]);
  return (
    <Page name="profit">
      <Tabs attr="per" label={t('periodL')} items={PERIODS.map((k) => [k, t('periods')[k]] as const)} value={period} onPick={(profitPeriod) => set({ profitPeriod })} />
      <Lead id="p-profit" label={from === to ? f.dateLong(from) : `${f.dateShort(from)} – ${f.dateShort(to)}`} value={!all.riceKg && all.unknownKg ? t('noData') : f.jt(all.profit)} tone={toneOf(all.profit)} note={all.riceKg ? t('profitFrom')(f.kg(all.riceKg), f.rp(all.profit / all.riceKg)) : !all.unknownKg && t('noMillYet')} />
      {all.riceKg > 0 && (
        <Facts rows={[
          { label: t('riceWorth'), value: f.rp(all.saleRp) },
          { label: t('bypL'), value: '+' + f.rp(all.bypRp) },
          { label: t('paddyCost'), value: '−' + f.rp(all.paddyRp) },
          { label: t('procL'), value: '−' + f.rp(all.millRp) },
          { label: all.profit < 0 ? t('lossW') : t('profitW'), value: f.rp(all.profit), tone: toneOf(all.profit), sum: true },
        ]} />
      )}
      {all.unknownKg > 0 && <Empty>{t('unknownKg')(f.kg(all.unknownKg))}</Empty>}
      <Hint>{t('profitHow')}</Hint>
      {all.riceKg > 0 && <Hint>{t('costUsed')(f.rp(all.millRp / all.riceKg))}{V.snaps.length === 1 && !V.snaps[0].terms.procReal && ` ${t('costSoon')(V.snaps[0].terms.costDays)}`}</Hint>}
      {per.length > 1 && (
        <Section title={t('perMill')}>
          <Rows>
            {per.map(({ mill, sum }) => {
              const s = V.snapOf(mill.id)!;
              return <Row key={mill.id} title={mill.name} to="mill" query={`?id=${mill.id}`} amount={f.jt(sum.profit)} tone={toneOf(sum.profit)} parts={[f.kg(sum.riceKg), `${t('yield').toLowerCase()} ${f.pct(s.terms.yield)}`, t('costKg')(f.rp(s.cost))]} />;
            })}
          </Rows>
        </Section>
      )}
      {/* The calendar starts with the month of the period, so both are about the same days. */}
      <ProfitMonth key={period === 'lastMonth' ? 1 : 0} start={period === 'lastMonth' ? 1 : 0} />
    </Page>
  );
}
