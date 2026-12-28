'use client';

// Orders from buyers: what is still to deliver, a form to add one, and the latest 15 that are done.
import * as M from '@/lib/model';
import { useApp } from '@/lib/store';
import { addOrder, closeOrder, today } from '@/lib/saves';
import { Field, MillPick, Pick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import { HideButton, Waiting, millPrefix } from '@/components/ui/Row';
import Page from '@/components/ui/Page';

const MOST_DONE = 15;
const MOST_NAMES = 500; // more names than this make the name box slow
const ITEMS = ['rice', 'broken', 'bran', 'husk'] as const;

const isLate = (o: M.OrderRow) => !o.done && o.daysLeft != null && o.daysLeft < 0;
const isSoon = (o: M.OrderRow) => !o.done && o.daysLeft != null && o.daysLeft <= 2;

export default function OrdersPage() {
  const { V, data, t, f } = useApp();
  const names = new Map((data.buyers || []).map((b) => [b.id, b.name]));
  const open = V.orders.filter((o) => !o.done);
  const done = V.orders.filter((o) => o.done).slice(0, MOST_DONE);
  const late = open.filter(isLate).length;
  const line = (o: M.OrderRow) => <OrderLine key={o.id} o={o} buyer={names.get(o.buyer_id) || '–'} />;
  return (
    <Page name="orders">
      <div className="duo owed">
        <div><span className="lab">{t('ordOpen')}</span><b>{open.length}</b><small className="lab">{f.tn(open.reduce((sum, o) => sum + o.leftKg, 0))} {t('ordLeft')}</small></div>
        <div><span className="lab">{t('ordLate')}</span><b className={late ? 'neg' : ''}>{late}</b></div>
      </div>
      <Heading>{t('ordOpenL')}</Heading>
      {open.length ? open.map(line) : <Empty>{t('ordNone')}</Empty>}
      <OrderForm />
      {done.length > 0 && <><Heading>{t('ordDone')}</Heading>{done.map(line)}</>}
    </Page>
  );
}

/** One order: the buyer, what and when, how much is left, and the buttons to close or delete it. */
function OrderLine({ o, buyer }: { o: M.OrderRow; buyer: string }) {
  const { V, t, f } = useApp();
  const mayChange = !o._pending && V.canAt(o.mill_id, 'ordersAdd');
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{buyer}</div>
        <div className="s">
          {millPrefix(V, o.mill_id)}{t('items')[o.item]} ·{' '}
          <DueDate o={o} />
          {o.price_per_kg ? ` · ${f.rp(o.price_per_kg)}/kg` : ''}{o.note ? ` · ${o.note}` : ''}
          <Waiting r={o} />
        </div>
      </div>
      <div className="r" style={{ maxWidth: '36%' }}>{f.fmt(o.leftKg)} kg<small>{t('ofKg')(f.fmt(o.deliveredKg), f.fmt(Number(o.kg)))}</small></div>
      {!o.done && mayChange && <button className="swap" data-closeorder={o.id} onClick={() => closeOrder(o.id)}>{t('closeOrder')}</button>}
      {mayChange && <HideButton table="orders" id={o.id} />}
    </div>
  );
}

/** When it has to be there, and how long that still is. For an order that is done only the date is left. */
function DueDate({ o }: { o: M.OrderRow }) {
  const { t, f } = useApp();
  if (!o.due_on) return t('noDue');
  const date = f.dateShort(String(o.due_on).slice(0, 10));
  return o.done ? date : <span className={isLate(o) ? 'neg' : isSoon(o) ? 'wrn' : ''}>{t('dueL')(date, o.daysLeft!)}</span>;
}

function OrderForm() {
  const { V, data, t, isId } = useApp();
  const mills = V.millsWhere('ordersAdd');
  if (!mills.length) return null;
  return (
    <>
      <Heading>{t('ordAdd')}</Heading>
      <SaveForm name="order" plain onSave={addOrder}>
        <datalist id="dl-buyers">{(data.buyers || []).slice(0, MOST_NAMES).map((b) => <option key={b.id} value={b.name} />)}</datalist>
        <Field name="buyer" label={t('buyer')} required maxLength={80} list="dl-buyers" autoComplete="off" />
        <MillPick mills={mills} />
        <Pick name="item" label={isId ? 'Barang' : 'Item'} options={ITEMS.map((i) => [i, t('items')[i]] as const)} />
        <div className="two">
          <Field name="kg" label="kg" type="number" required min={1} max={2000000} />
          <Field name="price_per_kg" label={t('priceOpt')} type="number" min={1} max={100000} />
        </div>
        <Field name="due_on" label={t('dueOn')} type="date" min={today()} max={M.addDays(today(), 730)} />
        <Field name="note" label={t('note')} maxLength={200} />
        <p className="lab">{t('ordHint')}</p>
        <button className="pill k" type="submit">{t('save')}</button>
      </SaveForm>
    </>
  );
}
