'use client';

// Farmers and buyers: the list to search in, and the page of one person with their money, receipts and phone number.
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { openForm, openSheet } from '@/lib/actions';
import * as M from '@/lib/model';
import type { PageName } from '@/lib/pages';
import { waLink } from '@/lib/receipt';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';
import Icon from '../ui/Icon';
import { Empty, Facts, Rows, Section, type FactRow } from '../ui/Layout';
import Page from '../ui/Page';
import { Row } from '../ui/Row';
import { RecordList } from './Records';

export type Side = 'buy' | 'sell';
const PAGES: Record<Side, { list: PageName; one: PageName; form: 'farmer' | 'buyer' }> = { buy: { list: 'farmers', one: 'farmer', form: 'farmer' }, sell: { list: 'buyers', one: 'buyer', form: 'buyer' } };

/** What each person is still owed, or still owes. */
const useOpenMoney = (side: Side) => {
  const { V } = useApp(), list = side === 'buy' ? V.owed?.farmers : V.owed?.buyers;
  return new Map(list ? M.owedPeople(list).map((p) => [p.id, p.total]) : []);
};

export function PeopleList({ side }: { side: Side }) {
  const { V, data, t, f } = useApp();
  const [find, setFind] = useState('');
  const open = useOpenMoney(side), people = side === 'buy' ? data.farmers : data.buyers, best = new Map(V.farmers.map((r) => [r.id, r.yield]));
  const words = find.trim().toLowerCase();
  const shown = people.filter((p) => !p.deleted_at && `${p.name} ${p.village ?? ''}`.toLowerCase().includes(words)).sort((a, b) => (open.get(b.id) ?? 0) - (open.get(a.id) ?? 0) || (a.name < b.name ? -1 : 1));
  return (
    <Page name={PAGES[side].list}>
      {people.length > 6 && <label className="search"><Icon name="search" /><input data-find type="search" aria-label={t('typeName')} placeholder={t('typeName')} value={find} onChange={(e) => setFind(e.target.value)} /></label>}
      {shown.length ? (
        <Rows>
          {shown.map((p) => {
            const owes = open.get(p.id), kasbon = side === 'buy' && V.advLeft.get(p.id)?.left;
            return (
              <Row
                key={p.id} title={p.name} amount={owes ? f.rp(owes) : undefined} to={PAGES[side].one} query={`?id=${p.id}`} data={{ 'data-person': p.id }}
                parts={[p.village, owes ? { text: t('unpaidL'), tone: 'wrn' } : '', kasbon ? t('kasbonOf')(f.rp(kasbon)) : '', best.has(p.id) && t('yieldOf')(f.pct(best.get(p.id)))]}
              />
            );
          })}
        </Rows>
      ) : <Empty>{find ? t('findNone')(find) : t(side === 'buy' ? 'farmersNone' : 'buyersNone')}</Empty>}
    </Page>
  );
}

/** `facts` and `children` are what only farmers or only buyers have. */
export function PersonPage({ side, facts, actions, children }: { side: Side; facts?: (id: Id) => (FactRow | false)[]; actions?: (id: Id) => ReactNode; children?: (id: Id) => ReactNode }) {
  const { V, data, t, f } = useApp();
  const id = useSearchParams().get('id'), p = (side === 'buy' ? data.farmers : data.buyers).find((x) => x.id === id);
  if (!p) return <Page name={PAGES[side].one}><Empty>{t('personGone')}</Empty></Page>;
  const list = side === 'buy' ? V.owed?.farmers : V.owed?.buyers;
  const open = list?.rows.filter((r) => (r.farmer_id ?? r.buyer_id) === p.id) ?? [], total = open.reduce((sum, r) => sum + r.payable, 0);
  // Only the receipts that this person may pay now: no signal yet, or above the limit, waits.
  const payable = open.filter((r) => !r._pending && V.canAt(r.mill_id, side === 'buy' ? 'payFarmer' : 'payBuyer') && (side === 'sell' || !M.needsPayOk(r, V.limit, V.owner)));
  const waiting = side === 'buy' && V.canSee('payFarmer') ? open.filter((r) => M.needsPayOk(r, V.limit, V.owner)).length : 0;
  const records = side === 'buy' ? data.buys.filter((r) => r.farmer_id === p.id) : data.sales.filter((r) => r.buyer_id === p.id);
  const there = [...records, ...open.filter((o) => !records.some((r) => r.id === o.id))].filter((r) => !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <Page name={PAGES[side].one} title={p.name} sub={[p.phone, p.village].filter(Boolean).join(', ')}>
      <Facts rows={[
        V.money && { label: t(side === 'buy' ? 'toFarmerL' : 'fromBuyerL'), value: total ? f.rp(total) : t('nothingOpen'), note: open.length ? t('nRec')(open.length) : undefined, sum: true },
        ...(facts?.(p.id) ?? []),
      ]} />
      {waiting > 0 && <p className="hint wrn" data-waiting>{t(V.owner ? 'payLeftNo' : 'payLeftOut')(waiting)}</p>}
      <div className="sec btns">
        {payable.length > 0 && <button className="btn k" data-payall onClick={() => openSheet({ kind: 'pay', side, ids: payable.map((r) => r.id), left: waiting })}><Icon name="payments" />{t(side === 'buy' ? 'payFarmer' : 'getPaid')}</button>}
        {actions?.(p.id)}
        {p.phone && <a className="btn" href={waLink(p.phone, '')} target="_blank" rel="noopener"><Icon name="wa" />WhatsApp</a>}
        {V.canSee('adjust') && <button className="btn" data-editperson onClick={() => openForm(PAGES[side].form, p.id)}><Icon name="edit" />{p.phone ? t('phoneEdit') : t('phoneAdd')}</button>}
      </div>
      {children?.(p.id)}
      <Section title={t(side === 'buy' ? 'hisPaddy' : 'hisBuys')}>
        {there.length ? <RecordList table={side === 'buy' ? 'paddy_purchases' : 'sales'} rows={there} own /> : <Empty>{t('hNone')}</Empty>}
      </Section>
    </Page>
  );
}
