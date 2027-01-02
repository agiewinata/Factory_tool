'use client';

// A short report about the business for a bank, for the owner: the last twelve whole months and where everything stands today. It prints on a page or two.
import { useState } from 'react';
import TwoFigures from '@/components/shared/TwoFigures';
import { Empty, Heading, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PrintButton from '@/components/ui/Print';
import { excel } from '@/lib/files';
import * as M from '@/lib/model';
import { useBooks } from '@/lib/older';
import { useApp } from '@/lib/store';

export default function BankPage() {
  const { S, V, mills, company, t, f } = useApp(), [all, setAll] = useState(V.many);
  const years = M.bankYears(V.now), { ready, failed } = useBooks(years), which = all ? mills : [V.mill], name = all ? company : `${company}, ${V.mill.name}`;
  const report = ready ? M.bankYear(years.map((y) => S.books[y].got), which.map((m) => m.id), V.now) : null;
  const at = (m: M.BankMonth) => `${f.monthShort(`${m.year}-${String(m.month).padStart(2, '0')}-15`)} ${m.year}`;
  return (
    <Page name="bank">
      {V.many && <div className="noprint"><Tabs attr="bankmill" items={[['all', t('bankAll')], ['one', V.mill.name]] as const} value={all ? 'all' : 'one'} onPick={(k) => setAll(k === 'all')} style={{ marginTop: 10 }} /></div>}
      <div className="onpaper"><b>{t('bankFor')}: {name}</b><span>{t('bankDate')(f.dateYear(V.day))}</span></div>
      {!report ? <Empty>{t(failed ? 'calNoSignal' : 'loading')}</Empty> : !report.months.length ? <Empty pad={24}>{t('bankFew')}</Empty> : (
        <>
          <TwoFigures figures={[
            { label: t('bankAvg'), value: f.jt(report.average), color: (report.average ?? 0) < 0 ? 'neg' : '', note: t('bankAvgS')(report.good, report.months.length) },
            { label: t('bankMoney'), value: f.jt(report.sum.moneyIn - report.sum.moneyOut), note: t('bankPeriod')(at(report.months[0]), at(report.months.at(-1)!)) },
          ]} />
          <Heading>{t('bankWork')}</Heading>
          <Business which={which} report={report} />
          <Heading>{t('bankYear')}</Heading>
          <MonthTable report={report} at={at} />
          <Heading>{t('bankPos')}</Heading>
          <Position which={which} />
          <p className="e-note">{t('bankHow')}</p>
          <div className="onpaper sign"><span>{t('bankSign')}</span><span>{S.email.split('@')[0]}, {f.dateYear(V.day)}</span></div>
          <div className="btns noprint"><PrintButton label={t('bankPrint')} /><button className="pill o" data-xlsx onClick={() => excel((x) => x.downloadBank(report, M.bankPosition(S.data!, which, V.now), name))}>{t('download')}</button></div>
        </>
      )}
    </Page>
  );
}

const Lines = ({ lines }: { lines: [string, string, ('' | 'sub' | 'tot')?][] }) => <div className="lines">{lines.map(([name, value, look], i) => <div key={i} className={look || undefined}><span>{name}</span><b>{value}</b></div>)}</div>;

function Business({ which, report }: { which: App['mills']; report: M.BankYear }) {
  const { S, V, t, f } = useApp(), x = M.bankPosition(S.data!, which, V.now);
  return (
    <>
      <Lines lines={[
        [t('bankCap'), t('bankCapV')(f.fmt(x.capacity, x.capacity % 1 ? 1 : 0))], [t('bankMade'), f.tn(report.madeKg)], [t('bookIncome'), f.rp(report.sum.income)], [t('bankFarmers'), String(x.farmers)], [t('bankBuyers'), String(x.buyers)],
      ]} />
      {x.permits.length > 0 && <><p className="lab" style={{ margin: '16px 0 0' }}>{t('bankPermits')}</p><Lines lines={x.permits.map((p) => [p.name, p.expires_on ? t('bankUntil')(f.dateYear(String(p.expires_on).slice(0, 10))) : t('bankNoEnd')])} /></>}
    </>
  );
}
type App = ReturnType<typeof useApp>;

function MonthTable({ report, at }: { report: M.BankYear; at: (m: M.BankMonth) => string }) {
  const { t, f } = useApp();
  const row = (key: string, name: string, kg: number, b: M.BookMonth, look?: string) => (
    <tr key={key} className={look}><td>{name}</td><td className="hm">{f.tn(kg, 0)}</td><td>{f.jt(b.income)}</td><td className="hm">{f.jt(b.paddy == null ? null : b.paddy + b.spent)}</td><td className={(b.profit ?? 0) < 0 ? 'neg' : ''}>{f.jt(b.profit)}</td><td className="hm">{f.jt(b.moneyIn - b.moneyOut)}</td></tr>
  );
  return (
    <div className="scroll books">
      <table>
        <thead><tr><th>{t('bookMonth')}</th><th className="hm">{t('items').rice}</th><th>{t('bookIncome')}</th><th className="hm">{t('bookCosts')}</th><th>{t('bookNet')}</th><th className="hm">{t('bookCash')}</th></tr></thead>
        <tbody>{report.months.map((m) => row(at(m), at(m), m.madeKg, m))}{row('sum', t('total'), report.madeKg, report.sum, 'tot')}</tbody>
      </table>
    </div>
  );
}

function Position({ which }: { which: App['mills'] }) {
  const { S, V, t, f } = useApp(), x = M.bankPosition(S.data!, which, V.now);
  return <Lines lines={[[t('bankStock'), f.rp(x.stock)], [t('bankOwed'), f.rp(x.owed)], ...(x.advances ? [[t('bankAdv'), f.rp(x.advances)] as [string, string]] : []), [t('bankCash'), x.cash == null ? '–' : f.rp(x.cash)], [t('bankDebt'), `−${f.rp(x.debt)}`], [t('bankNet'), f.rp(x.net), 'tot']]} />;
}
