'use client';

// One buyer: what is still open and since when, a reminder that is ready to send, and for the owner their limit and days to pay.
import type { Bill, BuyerRow } from '@/lib/model';
import { markReminded, saveBuyer, saveCredit } from '@/lib/saves-credit';
import { useApp } from '@/lib/store';
import { reminderText } from '@/lib/work-texts';
import { SendText } from '../shared/Receipts';
import { Field, SaveForm } from '../ui/Form';
import { Empty, Heading } from '../ui/Layout';
import Page from '../ui/Page';
import PageLink from '../ui/PageLink';

export default function BuyerPage({ b }: { b: BuyerRow }) {
  const app = useApp(), { V, t, f } = app, mayRemind = V.canSee('remind') && !b._pending;
  const limit = b.limit_rp == null ? t('limitNone') : f.rp(Number(b.limit_rp));
  return (
    <Page name="buyers" title={b.name} sub={b.phone || undefined}>
      <div className="lines" style={{ marginTop: 14 }}>
        <div><span>{t('billsT')}</span><b className={b.over ? 'wrn' : ''}>{f.rp(b.owes)}</b></div>
        {b.lateRp > 0 && <div><span>{t('lateNow')}<small>{t('lateBy')(b.lateDays)}</small></span><b className="neg">{f.rp(b.lateRp)}</b></div>}
        <div><span>{t('limitL').replace(' (Rp)', '')}</span><b>{limit}</b></div>
        {b.room != null && <div><span>{t('roomL')}</span><b className={b.room ? '' : 'neg'}>{f.rp(b.room)}</b></div>}
        <div><span>{t('termL')}</span><b>{b.pay_days == null ? t('termNone') : t('termN')(b.pay_days)}</b></div>
      </div>
      {b.owes > 0 && (
        <div className="btns">
          {mayRemind && <SendText text={reminderText(app, b)} phone={b.phone} label={t('remind')} onSend={() => markReminded(b.id)} />}
          <PageLink to="payments" className="pill o">{t('pages').payments[0]}</PageLink>
        </div>
      )}
      {b.owes > 0 && mayRemind && <p className="e-note">{b.remindedDays == null ? t('remindNone') : t('remindedAgo')(b.remindedDays)}{!b.phone && `. ${t('noPhone')}`}</p>}
      <Heading>{t('billsT')}</Heading>
      {b.bills.map((r) => <BillLine key={r.id} r={r} />)}
      {!b.bills.length && <Empty>{t('billsNone')}</Empty>}
      {V.canSee('credit') && !b._pending && (
        <>
          <Heading>{t('limitT')}</Heading>
          <SaveForm name="credit" plain onSave={(v) => saveCredit(b.id, v)}>
            <div className="two">
              <Field name="limit_rp" label={t('limitL')} type="number" min={0} max={100000000000} value={b.limit_rp} placeholder={t('limitNone')} />
              <Field name="pay_days" label={t('payDaysL')} type="number" min={0} max={365} value={b.pay_days} />
            </div>
            <p className="lab">{t('limitHint')}</p>
            <button className="pill k" type="submit">{t('save')}</button>
          </SaveForm>
        </>
      )}
      {mayRemind && (
        <>
          <Heading>{t('buyerEdit')}</Heading>
          <SaveForm name="buyer" plain onSave={(v) => saveBuyer(b.id, v)}>
            <Field name="name" label={t('buyer')} required maxLength={80} value={b.name} />
            <Field name="phone" label={t('phoneL')} type="tel" maxLength={30} value={b.phone} />
            <p className="lab">{t('phoneHint')}</p>
            <button className="pill o" type="submit">{t('save')}</button>
          </SaveForm>
        </>
      )}
    </Page>
  );
}

function BillLine({ r }: { r: Bill }) {
  const { t, f } = useApp();
  return (
    <div className="row">
      <div className="main">
        <div className="t" style={{ fontSize: 16 }}>{r.old ? t('oldBill') : `${t('items')[r.item ?? 'rice']}, ${f.kg(Number(r.kg))}`}</div>
        <div className="s">{f.dateOf(r.created_at)}<span className={r.late != null && r.late > 0 ? 'neg' : ''}>· {r.late == null ? t('daysAgo')(r.days) : r.late > 0 ? t('lateBy')(r.late) : t('dueIn')(-r.late)}</span>{r.old && r.note && <span>· {r.note}</span>}</div>
      </div>
      <div className="r">{f.rp(r.payable)}</div>
    </div>
  );
}
