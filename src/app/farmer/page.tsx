'use client';

// One farmer (/farmer?id=...): what they still get, their advance (kasbon), and the paddy they brought.
import { PersonPage } from '@/components/shared/People';
import { RecordList } from '@/components/shared/Records';
import Icon from '@/components/ui/Icon';
import { Hint, Section } from '@/components/ui/Layout';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';

export default function FarmerPage() {
  const { V, t, f } = useApp();
  const left = (id: Id) => V.advLeft.get(id)?.left || 0, rank = (id: Id) => V.farmers.find((r) => r.id === id);
  const may = V.canSee('advancesAdd');
  return (
    <PersonPage
      side="buy"
      facts={(id) => [
        { label: t('advLeftL'), value: left(id) ? f.rp(left(id)) : t('nothingOpen') },
        !!rank(id) && { label: t('hisYield'), value: f.pct(rank(id)!.yield), note: t('usualHere')(f.pct(V.snaps[0]?.terms.yield)) },
      ]}
      actions={(id) => may && (
        <>
          {left(id) > 0 && <button className="btn" data-repay={id} onClick={() => openForm('repay', id)}><Icon name="advances" />{t('repayBtn')}</button>}
          <button className="btn" data-lend onClick={() => openForm('advance', id)}><Icon name="advances" />{t('addKinds').advance[0]}</button>
        </>
      )}
    >
      {(id) => <Kasbon id={id} />}
    </PersonPage>
  );
}

/** What was lent and paid back. What was kept back from a purchase stands on that purchase. */
function Kasbon({ id }: { id: Id }) {
  const { data, t, f } = useApp();
  const rows = data.advances.filter((r) => r.farmer_id === id && !r.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const kept = data.buys.filter((r) => r.farmer_id === id && !r.deleted_at).reduce((sum, r) => sum + Number(r.advance_rp || 0), 0);
  if (!rows.length) return null;
  return <Section title={t('pages').advances[0]}><RecordList table="advances" rows={rows} step={5} />{kept > 0 && <Hint>{t('advKept')(f.rp(kept))}</Hint>}</Section>;
}
