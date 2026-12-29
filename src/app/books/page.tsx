'use client';

// Accounting: profit and loss, and the money that came in and went out, of a year or one month. For the open mill, or all together.
import { useState } from 'react';
import { BookLines, MoneyLines } from '@/components/shared/BookLines';
import { YearPick } from '@/components/shared/YearPick';
import { Pick } from '@/components/ui/Form';
import { Empty, Heading, Tabs } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { excel } from '@/lib/files';
import * as M from '@/lib/model';
import { useBooks } from '@/lib/older';
import { useApp } from '@/lib/store';

export default function BooksPage() {
  const { S, V, mills, viewOf, t, f } = useApp();
  const now = Number(V.day.slice(0, 4));
  const [year, setYear] = useState(now), [month, setMonth] = useState(0), [all, setAll] = useState(false);
  const { ready, failed } = useBooks([year]);
  const which = all ? mills.filter((m) => viewOf(m.id).money) : [V.mill];
  const books = ready ? M.bookYear(S.books[year].got, which.map((m) => m.id)) : null;
  const shown = books && (month ? books.months[month - 1] : books.year);
  const name = all ? t('all') : V.mill.name;
  const last = year === now ? Number(V.day.slice(5, 7)) : 12;
  const monthNames = Array.from({ length: last }, (_, i) => f.monthName(i + 1, year));
  return (
    <Page name="books">
      {V.many && <Tabs attr="bmill" items={[['one', V.mill.name], ['all', t('all')]] as const} value={all ? 'all' : 'one'} onPick={(k) => setAll(k === 'all')} style={{ marginTop: 10 }} />}
      <YearPick year={year} onPick={(y) => { setYear(y); setMonth(0); }} />
      <Pick label={t('periodL')} name="month" data-bmonth value={String(month)} options={[['0', t('wholeYear')], ...monthNames.map((m, i) => [String(i + 1), m] as const)]} onChange={(e) => setMonth(Number(e.target.value))} />
      {!books || !shown ? <Empty>{t(failed ? 'calNoSignal' : 'loading')}</Empty> : (
        <>
          <Heading>{t('bookProfit')}</Heading>
          <BookLines b={shown} />
          <p className="e-note">{t('bookWhy')}</p>
          <Heading>{t('bookMoney')}</Heading>
          <MoneyLines b={shown} />
          <p className="e-note">{t('bookMoneyWhy')}</p>
          <Heading>{t('bookMonths')}</Heading>
          <Months months={books.months.slice(0, last)} year={books.year} names={monthNames} />
          <button className="pill k" data-xlsx style={{ width: '100%', margin: '18px 0 0' }} onClick={() => excel((x) => x.downloadBooks(books, year, name))}>{t('download')}</button>
          <p className="e-note">{t('bookAdvice')}</p>
        </>
      )}
    </Page>
  );
}

/** The months below each other, with the year under them. */
function Months({ months, year, names }: { months: M.BookMonth[]; year: M.BookMonth; names: string[] }) {
  const { t, f } = useApp();
  const line = (b: M.BookMonth, name: string) => (
    <tr key={b.month} className={b.month ? undefined : 'tot'}>
      <td>{name}</td><td>{f.jt(b.income)}</td><td className="hm">{f.jt(b.paddy == null ? null : b.paddy + b.spent)}</td>
      <td className={(b.profit ?? 0) < 0 ? 'neg' : ''}>{f.jt(b.profit)}</td><td className="hm">{f.jt(b.moneyIn - b.moneyOut)}</td>
    </tr>
  );
  return (
    <div className="scroll books">
      <table>
        <thead><tr><th>{t('bookMonth')}</th><th>{t('bookIncome')}</th><th className="hm">{t('bookCosts')}</th><th>{t('bookNet')}</th><th className="hm">{t('bookCash')}</th></tr></thead>
        <tbody>{months.map((b, i) => line(b, names[i]))}{line(year, t('total'))}</tbody>
      </table>
    </div>
  );
}
