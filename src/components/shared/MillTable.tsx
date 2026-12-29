'use client';

// The table of all mills. A click (or Enter) on a row opens that mill.
import { openMill } from '@/lib/actions';
import { useApp } from '@/lib/store';
import type { View } from '@/lib/view';
import { Silo } from './MillParts';
import { Bar } from '../ui/motion';
import { MillState } from '../ui/Row';

export default function MillTable({ views }: { views: View[] }) {
  const { t } = useApp();
  const money = views.some((v) => v.money);
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{t('mills')}</th><th>{t('riceT')}</th><th className="hm">{t('yield')}</th>
            {money && <><th className="hm">{t('cost')}</th><th>{t('margin')}</th></>}
          </tr>
        </thead>
        <tbody>{views.map((v) => <MillRow key={v.mill.id} v={v} money={money} />)}</tbody>
      </table>
    </div>
  );
}

/** One mill: name and state, rice made today against what it can make, yield, cost and margin per kilo. */
function MillRow({ v: { snap: s, status, money: own }, money }: { v: View; money: boolean }) {
  const { f } = useApp();
  const open = () => openMill(s.id);
  return (
    <tr data-wmill={s.id} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open(); }}>
      <td><div className="nm"><Silo s={s} /><div>{s.name}<div className="s"><MillState st={status} /></div></div></div></td>
      <td>{f.tn(s.riceKg)}<span className="mini hm"><Bar w={Math.min(100, (s.riceKg / (s.cap * 1000)) * 100)} /></span></td>
      <td className="hm">{f.pct(s.terms.yield)}</td>
      {money && (
        <>
          <td className="hm">{own ? f.rp(s.cost) : '–'}</td>
          <td className={!own || s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'} style={{ fontWeight: 500 }}>{own ? f.sg(s.margin) : '–'}</td>
        </>
      )}
    </tr>
  );
}
