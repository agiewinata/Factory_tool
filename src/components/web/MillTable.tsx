'use client';

// The table of all mills on the overview. A click (or Enter) on a row opens that mill.
import { goTo } from '@/lib/nav';
import { useApp } from '@/lib/store';
import type { MillSnapshot } from '@/lib/model';
import { Silo } from '../shared/MillParts';
import { Bar } from '../ui/motion';
import { MillState } from '../ui/Row';

export default function MillTable() {
  const { V, t } = useApp();
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{t('mills')}</th><th>{t('riceT')}</th><th className="hm">{t('yield')}</th>
            {V.money && <><th className="hm">{t('cost')}</th><th>{t('margin')}</th></>}
          </tr>
        </thead>
        <tbody>{V.snaps.map((s) => <MillRow key={s.id} s={s} />)}</tbody>
      </table>
    </div>
  );
}

/** One mill: name and state, rice made today against what it can make, yield, cost and margin per kilo. */
function MillRow({ s }: { s: MillSnapshot }) {
  const { V, f } = useApp();
  const open = () => goTo('mill', `?id=${s.id}`);
  return (
    <tr data-wmill={s.id} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open(); }}>
      <td><div className="nm"><Silo s={s} /><div>{s.name}<div className="s"><MillState st={V.status(s)} /></div></div></div></td>
      <td>{f.tn(s.riceKg)}<span className="mini"><Bar w={Math.min(100, (s.riceKg / (s.cap * 1000)) * 100)} /></span></td>
      <td className="hm">{f.pct(s.terms.yield)}</td>
      {V.money && (
        <>
          <td className="hm">{f.rp(s.cost)}</td>
          <td className={s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'} style={{ fontWeight: 500 }}>{f.sg(s.margin)}</td>
        </>
      )}
    </tr>
  );
}
