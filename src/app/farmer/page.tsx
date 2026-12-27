'use client';

// One farmer (/farmer?id=...): what they still get, their advance (kasbon), and the paddy they brought.
import KasbonList from '@/components/shared/Kasbon';
import { PersonPage } from '@/components/shared/People';
import Icon from '@/components/ui/Icon';
import { Section } from '@/components/ui/Layout';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';

export default function FarmerPage() {
  const { V, data, t, f } = useApp();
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
          {left(id) > 0 && <button className="btn" data-repay={id} onClick={() => openForm('repay', id)}><Icon name="payments" />{t('repayBtn')}</button>}
          <button className="btn" data-lend onClick={() => openForm('advance', id)}><Icon name="advances" />{t('addKinds').advance[0]}</button>
        </>
      )}
    >
      {(id) => data.advances.some((r) => r.farmer_id === id && !r.deleted_at) && <Section title={t('pages').advances[0]}><KasbonList farmer={id} step={6} /></Section>}
    </PersonPage>
  );
}
