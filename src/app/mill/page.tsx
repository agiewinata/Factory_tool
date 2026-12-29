'use client';

// Everything about the open mill in detail: how the rice flows through it, its numbers of today, quality, machines, stock and purchases.
import { FlowDrawing, Machines, MillFigures, MoneyPerKg, Quality, StockOf, TodaysPurchases } from '@/components/shared/MillParts';
import Page from '@/components/ui/Page';
import { MillState } from '@/components/ui/Row';
import { useApp } from '@/lib/store';

export default function MillPage() {
  const { S, V, t, f } = useApp(), { snap: s, status } = V, phone = S.mode === 'phone';
  return (
    <Page name="mill" title={s.name} sub={<span className="dstate"><MillState st={status} /><span>{t('perDay')(f.fmt(s.cap, 0))}</span><span>{t('yield')} {f.pct(s.terms.yield)}</span></span>}>
      <div style={phone ? { margin: '26px -4px 6px' } : { borderTop: '1px solid var(--ink)', padding: '28px 0 18px' }}><FlowDrawing s={s} /></div>
      <div className={phone ? 'figs' : 'wfig'} style={{ borderTop: '1px solid var(--line)' }}><MillFigures s={s} /></div>
      {/* Each part shows only to people whose role may see it. */}
      <MoneyPerKg s={s} /><Quality s={s} /><Machines s={s} /><StockOf s={s} /><TodaysPurchases s={s} />
    </Page>
  );
}
