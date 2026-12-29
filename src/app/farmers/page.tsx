'use client';

// The farmers of the open mill: what each one sold here, what is still to pay them and what they still owe. /farmers?id=... is one farmer.
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import FarmerPage from '@/components/shared/FarmerPage';
import FarmerForm from '@/components/shared/FarmerForm';
import TwoFigures from '@/components/shared/TwoFigures';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import { Waiting } from '@/components/ui/Row';
import * as M from '@/lib/model';
import { addFarmer } from '@/lib/saves-desk';
import { useApp } from '@/lib/store';

const MOST_ROWS = 100;

export default function FarmersPage() {
  const { data } = useApp();
  const id = useSearchParams().get('id'), farmer = M.farmerRows(data).find((r) => r.id === id);
  return farmer ? <FarmerPage key={farmer.id} r={farmer} /> : <AllFarmers />;
}

function AllFarmers() {
  const { V, data, t, f } = useApp();
  const [typed, setTyped] = useState('');
  const rows = M.farmerRows(data), words = typed.trim().toLowerCase();
  const found = words ? rows.filter((r) => `${r.name} ${r.village ?? ''} ${r.phone ?? ''}`.toLowerCase().includes(words)) : rows;
  const owes = rows.filter((r) => r.owes > 0), sum = (of: (r: M.FarmerRow) => number) => rows.reduce((a, r) => a + of(r), 0);
  return (
    <Page name="farmers">
      <TwoFigures figures={[
        { label: t('farmersL'), value: rows.length, note: t('farmersSold')(rows.filter((r) => r.loads).length) },
        V.canSee('advancesSee') ? { label: t('advTotal'), value: f.jt(sum((r) => r.owes)), color: owes.length ? 'wrn' : '', note: t('advN')(owes.length) } : { label: t('farmersKg'), value: f.tn(sum((r) => r.soldKg)), note: '' },
      ]} />
      {rows.length > 8 && <label className="fld" style={{ marginTop: 16 }}><span>{t('farmerFind')}</span><input type="search" data-find value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>}
      <Heading>{t('farmersT')}</Heading>
      {found.slice(0, MOST_ROWS).map((r) => <FarmerLine key={r.id} r={r} />)}
      {!found.length && <Empty>{t(words ? 'farmerNoMatch' : 'farmersNone')}</Empty>}
      {found.length > MOST_ROWS && <Empty pad={10}>{t('andMore')(found.length - MOST_ROWS)}</Empty>}
      {V.canSee('farmersAdd') && <><Heading>{t('farmerAdd')}</Heading><FarmerForm onSave={addFarmer} /></>}
    </Page>
  );
}

/** One farmer: how much they sold, and in colour what is still to settle. */
function FarmerLine({ r }: { r: M.FarmerRow }) {
  const { V, t, f } = useApp();
  const parts = [
    { is: 'sold', text: [r.village, r.loads ? t('loadsN')(r.loads) : t('farmerNew')].filter(Boolean).join(' · ') },
    { is: 'neg', text: V.money && r.toPay > 0 && `${t('farmerToPay')} ${f.jt(r.toPay)}` },
    { is: 'wrn', text: r.owes > 0 && `${t('okAdv')} ${f.jt(r.owes)}` },
  ].filter((x) => x.text);
  return (
    <PageLink to="farmers" query={`?id=${r.id}`} className="row" data-farmer={r.id}>
      <div className="main">
        <div className="t">{r.name}</div>
        <div className="s">
          {parts.map((x, k) => <span key={x.is} className={x.is}>{x.text}{k < parts.length - 1 && ' ·'}</span>)}
          <Waiting r={r} />
        </div>
      </div>
      <div className="r">{f.tn(r.soldKg)}{V.money && <small>{f.jt(r.soldRp)}</small>}</div>
      <Icon name="chev" className="ico chev" />
    </PageLink>
  );
}
