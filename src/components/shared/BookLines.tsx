'use client';

// The two lists of the accounting page: from sales to profit, and from money in to what is left.
import { EXPENSE_KINDS, MONEY_IN, MONEY_OUT, type BookMonth, type MoneyKey } from '@/lib/model';
import { useApp } from '@/lib/store';

interface Line { name: string; rp: number | null; note?: string; /** A sum, a line below one, or the last one. */ look?: 'sub' | 'tot'; sign?: '−' }
function Lines({ lines }: { lines: Line[] }) {
  const { f } = useApp();
  return (
    <div className="lines">
      {lines.map(({ name, rp, note, look, sign }) => (
        <div key={name} className={look}>
          <span>{name}{note && <small>{note}</small>}</span>
          <b className={look === 'tot' ? ((rp ?? 0) < 0 ? 'neg' : 'pos') : ''}>{rp ? sign : ''}{f.rp(rp)}</b>
        </div>
      ))}
    </div>
  );
}

export function BookLines({ b }: { b: BookMonth }) {
  const { t, f } = useApp();
  const costs = EXPENSE_KINDS.filter((k) => b.costs[k]).map((k): Line => ({ name: t('expKinds')[k], rp: b.costs[k]!, look: 'sub', sign: '−' }));
  return (
    <Lines lines={[
      { name: t('bookRice'), rp: b.rice, note: f.tn(b.soldKg), look: 'sub' }, { name: t('bookOther'), rp: b.other, look: 'sub' },
      ...(b.toll ? [{ name: t('bookToll'), rp: b.toll, look: 'sub' } as Line] : []),
      { name: t('bookIncome'), rp: b.income },
      { name: t('bookPaddy'), rp: b.paddy, note: b.paddy == null ? t('bookNoPrice') : undefined, look: 'sub', sign: '−' }, ...costs,
      { name: t('bookCosts'), rp: b.paddy == null ? null : b.paddy + b.spent, sign: '−' },
      { name: t('bookNet'), rp: b.profit, look: 'tot' },
    ]}
    />
  );
}

export function MoneyLines({ b }: { b: BookMonth }) {
  const { t } = useApp(), names = t('moneyNames');
  // Milling fees and old bills only show for a mill that has them.
  const seen = (k: MoneyKey) => !(['toll', 'oldIn', 'oldOut'] as MoneyKey[]).includes(k) || b.money[k] !== 0;
  return (
    <Lines lines={[
      ...MONEY_IN.filter(seen).map((k): Line => ({ name: names[k], rp: b.money[k], look: 'sub' })), { name: t('bookIn'), rp: b.moneyIn },
      ...MONEY_OUT.filter(seen).map((k): Line => ({ name: names[k], rp: b.money[k], look: 'sub', sign: '−' })), { name: t('bookOut'), rp: b.moneyOut, sign: '−' },
      { name: t('bookLeft'), rp: b.moneyIn - b.moneyOut, look: 'tot' },
    ]}
    />
  );
}
