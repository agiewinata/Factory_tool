'use client';

// Today on the first page: the profit so far, the money that is still open, and what was recorded.
import type { MillSnapshot } from '@/lib/model';
import { toneOf } from '@/lib/lines';
import { useApp } from '@/lib/store';
import { RecordRow } from '../shared/Records';
import { Empty, Lead, Rows, Section } from '../ui/Layout';
import { SeeAll } from '../ui/PageLink';
import { Row } from '../ui/Row';

const sum = (snaps: MillSnapshot[], of: (s: MillSnapshot) => number) => snaps.reduce((a, s) => a + of(s), 0);

/** The profit of today with what it comes from. People who may not see money get the rice of today. */
export function ProfitLead() {
  const { V, t, f } = useApp(), { snaps } = V;
  const rice = sum(snaps, (s) => s.riceKg), paddy = sum(snaps, (s) => s.paddyInKg);
  const flow = t('todayFlow')(f.kg(paddy), f.kg(rice));
  if (!V.money && !rice) return paddy ? <Lead id="h-paddy" label={t('paddyToday')} value={f.kg(paddy)} /> : null; // at the gate only paddy counts
  if (!V.money) return <Lead id="h-rice" label={t('riceToday')} value={f.kg(rice)} note={flow} />;
  if (!rice) return paddy ? <Lead id="h-profit" label={t('profitToday')} value={t('noMillYet')} note={flow} /> : null;
  // No profit to show while a mill still misses a price.
  const profit = snaps.some((s) => s.profitToday == null) ? null : sum(snaps, (s) => s.profitToday ?? 0);
  return <Lead id="h-profit" label={t('profitToday')} value={profit == null ? t('noData') : f.jt(profit)} tone={toneOf(profit)} note={<>{t('profitWhy')(f.kg(rice))}<br />{flow}</>} />;
}

/** Money that is not paid yet: to farmers, and from buyers. */
export function OwedRows() {
  const { V, t, f } = useApp();
  if (!V.owed || !(V.owed.farmers.total || V.owed.buyers.total)) return null;
  const { farmers, buyers } = V.owed;
  return (
    <Section title={t('owedT')}>
      <Rows>
        <Row to="payments" title={t('toFarmers')} amount={f.jt(farmers.total)} parts={[t('nRec')(farmers.rows.length)]} />
        <Row to="payments" query="?side=sell" title={t('fromBuyers')} amount={f.jt(buyers.total)} parts={[t('nRec')(buyers.rows.length)]} />
      </Rows>
    </Section>
  );
}

const MOST = 6;
/** The latest records of today, the newest first. */
export function TodaysRecords() {
  const { V, data, t } = useApp();
  const rows = V.tl.slice(-MOST).reverse();
  if (!rows.length && !data.buys.length) return null; // a new company: the first steps say what to do
  return (
    <Section title={t('todayRecords')} action={V.tl.length > 0 && V.canSee('history') && <SeeAll to="history">{t('allRecords')}</SeeAll>}>
      {rows.length ? <Rows>{rows.map((e) => <RecordRow key={e.id} table={e.table} r={e.row} today />)}</Rows> : <Empty>{t('tlNone')}</Empty>}
    </Section>
  );
}
