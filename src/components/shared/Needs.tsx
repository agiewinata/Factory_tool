'use client';

// What needs a look. Equal things stand together, and each has the button for what to do about it.
import { deliverOrder, markChecked, openForm, openRecord, openSheet, pickCalcMill, weighTruck } from '@/lib/actions';
import type { Words } from '@/lib/i18n';
import { STAYS, type Alert, type Need } from '@/lib/model';
import { goTo } from '@/lib/nav';
import { mayOpen, PAGES, type PageName } from '@/lib/pages';
import { markServiced } from '@/lib/saves';
import { useApp, type App } from '@/lib/store';
import { Rows, Section } from '../ui/Layout';
import { Row } from '../ui/Row';

type Kind = keyof Words['al'] | keyof Words['sig'];
/** The title and the line below it. A warning sign (a.sig) has its own set of words. */
export function wordsOf({ t, f }: App, a: Alert): [string, string] {
  return a.sig ? t('sig')[a.kind as keyof Words['sig']](a, f) : t('al')[a.kind as keyof Words['al']](a, f);
}

const page = (to: PageName) => ({ may: ({ V }: App) => mayOpen(V, to), run: () => { goTo(to); } });
const record = { may: () => true, run: (a: Alert) => openRecord(a.record.table, a.record.id) };
/** What to do about each kind; the words on the button are t('doIt')[kind]. */
const ACTIONS: Record<Kind, { may: (app: App, a: Alert) => boolean; run: (a: Alert, app: App) => void }> = {
  loss: { may: ({ V }) => V.money, run: (a) => { pickCalcMill(a.mill!); goTo('margin'); } },
  service: { may: ({ V }, a) => V.canAt(a.mill, 'service'), run: (a) => { markServiced(a.machineId); } },
  serviceSoon: { may: ({ V }, a) => V.canAt(a.mill, 'service'), run: (a) => { markServiced(a.machineId); } },
  truckWait: { may: ({ V }, a) => V.canAt(a.mill, 'buy'), run: (a) => weighTruck(a.truckId) },
  negStock: { may: ({ V }, a) => V.canAt(a.mill, 'adjust'), run: (a) => openForm('stock', a.mill!) },
  orderDue: { may: ({ V }, a) => V.canAt(a.mill, 'sell'), run: (a, { V }) => { const o = V.orders.find((x) => x.id === a.orderId); if (o) deliverOrder(o); } },
  permit: { may: ({ V }) => V.canSee('permitsAdd'), run: (a) => openSheet({ kind: 'permit', permit: a.permit, renew: a.permitId }) },
  yearly: page('tax'), tax: page('tax'), okWait: page('approvals'), cashNeg: page('cash'), payNo: record,
  cashShort: { may: () => true, run: (a) => openRecord('cash_counts', a.id.split(':')[1]) },
  recountShort: { may: () => true, run: (a) => openRecord('stock_adjustments', a.id.split(':')[1]) },
  yieldDrop: record, priceHigh: record, twice: record, night: { may: () => true, run: (a, { t }) => (a.records.length > 1 ? openSheet({ kind: 'records', title: t('needT').night, rows: a.records }) : openRecord(a.records[0].table, a.records[0].id)) }, manyHides: page('changes'),
};

/** Everything of one kind: its heading when there are several, and a row for each. */
export function NeedGroup({ need }: { need: Need }) {
  const { t } = useApp(), many = need.items.length > 1, stays = STAYS.has(need.kind);
  return (
    <Section
      title={many ? t('needN')[need.kind as Kind](need.items.length) : t('needT')[need.kind as Kind]}
      action={many && !stays && <button className="link" data-doneall onClick={() => markChecked(need.items.map((a) => a.id))}>{t('checkedAll')}</button>}
    >
      <Rows>{need.items.map((a) => <NeedRow key={a.id} a={a} />)}</Rows>
    </Section>
  );
}
function NeedRow({ a }: { a: Alert }) {
  const app = useApp(), { t } = app;
  const [title, more] = wordsOf(app, a), { may, run } = ACTIONS[a.kind as Kind];
  return (
    <Row title={title} parts={[more]} icon="warning" iconTone={a.level} data={{ 'data-need': a.kind }}>
      {may(app, a) && <button className="btn" data-do={a.kind} onClick={() => run(a, app)}>{t('doIt')[a.kind as Kind]}</button>}
      {!STAYS.has(a.kind) && <button className="link" data-done={a.id} onClick={() => markChecked([a.id])}>{t('checkedBtn')}</button>}
    </Row>
  );
}

const MOST = 3;
/** The most urgent things on the first page, one line each; a tap opens the page with all of them. */
export function NeedsShort() {
  const app = useApp(), { V, t } = app, all = PAGES.alerts.waiting!(V);
  if (!V.needs.length) return null;
  return (
    <Section title={t('needsT')} action={V.needs.length > MOST && <button className="link" onClick={() => goTo('alerts')}>{t('seeAll')(all)}</button>}>
      <Rows>
        {V.needs.slice(0, MOST).map(({ kind, level, items }) => (
          <Row key={kind} icon="warning" iconTone={level} to="alerts" title={items.length > 1 ? t('needN')[kind as Kind](items.length) : wordsOf(app, items[0])[0]} />
        ))}
      </Rows>
    </Section>
  );
}
