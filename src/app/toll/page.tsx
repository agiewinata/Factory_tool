'use client';

// Jasa giling: paddy that belongs to others. /toll?id=... is one lot, /toll?owner=... is one owner with all their lots.
import { useSearchParams } from 'next/navigation';
import TwoFigures from '@/components/shared/TwoFigures';
import LotForm from '@/components/work/LotForm';
import { LotLine } from '@/components/work/LotLine';
import LotPage from '@/components/work/LotPage';
import OwnerPage from '@/components/work/OwnerPage';
import Icon from '@/components/ui/Icon';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PageLink from '@/components/ui/PageLink';
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';

const MOST_DONE = 15;

export default function TollPage() {
  const { V, data } = useApp(), query = useSearchParams();
  const lot = V.lots.find((l) => l.id === query.get('id')), owner = M.ownerRows(data, V.lots).find((o) => o.id === query.get('owner'));
  return lot ? <LotPage key={lot.id} lot={lot} /> : owner ? <OwnerPage key={owner.id} o={owner} /> : <AllLots />;
}

function AllLots() {
  const { V, data, t, f } = useApp();
  const open = V.lots.filter((l) => l.state !== 'done'), done = V.lots.filter((l) => l.state === 'done').slice(0, MOST_DONE), sum = M.tollTotals(V.lots), owners = M.ownerRows(data, V.lots);
  const rice = V.canSee('tollRunsSee') && V.money;
  return (
    <Page name="toll">
      <TwoFigures figures={[
        { label: t('tollOpen'), value: f.tn(sum.paddyKg), note: t('tollOpenN')(sum.open) },
        rice ? { label: t('tollBack'), value: f.tn(sum.riceKg), color: sum.riceKg ? 'wrn' : '', note: t('tollFeeLeft')(f.jt(sum.feeLeft)) } : { label: t('tollOwners'), value: owners.length, note: '' },
      ]} />
      {V.money && <p className="e-note">{t('tollApart')}</p>}
      <Heading>{t('tollRunning')}</Heading>
      {open.map((l) => <LotLine key={l.id} lot={l} />)}
      {!open.length && <Empty>{t('tollNone')}</Empty>}
      {V.canSee('tollIn') && <><Heading>{t('tollAdd')}</Heading><LotForm /></>}
      {owners.length > 0 && V.canSee('tollIn') && <><Heading>{t('tollOwners')}</Heading>{owners.map((o) => <OwnerLine key={o.id} o={o} />)}</>}
      {done.length > 0 && <><Heading>{t('tollDone')}</Heading>{done.map((l) => <LotLine key={l.id} lot={l} />)}</>}
    </Page>
  );
}

function OwnerLine({ o }: { o: M.OwnerRow }) {
  const { V, t, f } = useApp();
  return (
    <PageLink to="toll" query={`?owner=${o.id}`} className="row" data-owner={o.id}>
      <div className="main">
        <div className="t">{o.name}</div>
        <div className="s">{t('ownerKinds')[o.kind]}{V.canSee('tollDeal') && !o.terms && <span className="wrn">· {t('termsNone')}</span>}</div>
      </div>
      <div className="r">{f.tn(o.paddyKg)}{V.money && o.feeLeft > 0 && <small>{t('tollFeeLeft')(f.jt(o.feeLeft))}</small>}</div>
      <Icon name="chev" className="ico chev" />
    </PageLink>
  );
}
