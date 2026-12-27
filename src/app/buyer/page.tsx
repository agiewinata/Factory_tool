'use client';

// One buyer (/buyer?id=...): what they still have to pay, their open orders, and what they bought.
import { PersonPage } from '@/components/shared/People';
import { RecordList } from '@/components/shared/Records';
import Icon from '@/components/ui/Icon';
import { Section } from '@/components/ui/Layout';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function BuyerPage() {
  const { V, t } = useApp();
  return (
    <PersonPage side="sell" actions={(id) => V.canSee('ordersAdd') && <button className="btn" onClick={() => openForm('order', id)}><Icon name="orders" />{t('addKinds').order[0]}</button>}>
      {(id) => {
        const open = V.orders.filter((o) => o.buyer_id === id && !o.done);
        return open.length > 0 && <Section title={t('pages').orders[0]}><RecordList table="orders" rows={open} own /></Section>;
      }}
    </PersonPage>
  );
}
