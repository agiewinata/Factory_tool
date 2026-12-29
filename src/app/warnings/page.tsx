'use client';

// Warning signs: things in the records that look odd, to check and then mark as checked.
import { useApp } from '@/lib/store';
import { dismiss } from '@/lib/actions';
import type { Signal } from '@/lib/model';
import type { Words } from '@/lib/i18n';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { PhotoButton } from '@/components/shared/PhotoButton';
import TwoFigures from '@/components/shared/TwoFigures';

export default function WarningsPage() {
  const { V, t } = useApp();
  const open = V.openSigns, checked = V.sig.filter((g) => !open.includes(g));
  const bad = open.some((g) => g.level === 'bad');
  return (
    <Page name="warnings">
      <TwoFigures figures={[
        { label: t('sigOpen'), value: open.length, color: bad ? 'neg' : open.length ? 'wrn' : '', note: t('sigWeek') },
        { label: t('sigChecked'), value: checked.length, note: t('sigCheckedS') },
      ]} />
      <p className="lab" style={{ margin: '12px 0 0' }}>{t('sigHint')}</p>
      <Heading>{t('sigOpenL')}</Heading>
      {open.length ? open.map((g, k) => <Sign key={g.id} g={g} k={k} open />) : <Empty>{t('sigNone')}</Empty>}
      {checked.length > 0 && <Heading>{t('sigSeenL')}</Heading>}
      {checked.slice(0, 20).map((g, k) => <Sign key={g.id} g={g} k={k} />)}
    </Page>
  );
}

/** One warning sign, the `k`th in its list. An open one can be marked as checked. */
function Sign({ g, k, open = false }: { g: Signal; k: number; open?: boolean }) {
  const { V, data, t, f } = useApp();
  const [title, text] = t('sig')[g.kind as keyof Words['sig']]({ ...g, ...V.sigNames(g) }, f);
  // These two kinds are about one purchase, whose id is in the sign's own id: show its scale photo.
  const purchase = g.kind === 'twice' || g.kind === 'priceHigh' ? data.buys.find((b) => b.id === g.id.split(':')[1]) : null;
  return (
    <div className="row reveal" style={{ animationDelay: `${Math.min(k, 8) * 0.05}s`, alignItems: 'flex-start' }}>
      <span className="dot" style={{ marginTop: 9, color: `var(--${g.level})` }} />
      <div className="main">
        <div className="t">{title}</div>
        <div className="s" style={{ display: 'block' }}>{text} <span className="nw">{f.when(g.at)}</span></div>
        {open && <div className="acts" style={{ display: 'flex', gap: 18, marginTop: 8 }}><button className="swap" data-done={g.id} onClick={() => dismiss(g, true)}>{t('sigDone')}</button></div>}
      </div>
      {purchase && <PhotoButton r={purchase} />}
    </div>
  );
}
