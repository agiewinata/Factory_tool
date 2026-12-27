'use client';

// Orders from buyers: what is still to deliver, the soonest first, and the latest ones that are done.
import { RecordList } from '@/components/shared/Records';
import { Empty, Lead, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function OrdersPage() {
  const { V, t, f } = useApp();
  const open = V.orders.filter((o) => !o.done), done = V.orders.filter((o) => o.done);
  const late = open.filter((o) => o.daysLeft != null && o.daysLeft < 0).length;
  return (
    <Page name="orders" actions={V.canSee('ordersAdd') && <button className="btn k" data-form-open="order" onClick={() => openForm('order')}>{t('addKinds').order[0]}</button>}>
      {open.length > 0 && <Lead label={t('toDeliver')} value={f.kg(open.reduce((sum, o) => sum + o.leftKg, 0))} note={t('ordersN')(open.length, late)} />}
      {open.length ? <RecordList table="orders" rows={open} /> : <Empty>{t('ordNone')}</Empty>}
      {done.length > 0 && <Section title={t('ordDone')}><RecordList table="orders" rows={done} step={10} /></Section>}
    </Page>
  );
}
