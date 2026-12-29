'use client';

// Which mill is open: its name at the top of every page on the phone, and the list to open another one.
import { openMill, openSheet } from '@/lib/actions';
import { goTo } from '@/lib/nav';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';
import { SheetTitle } from '../record/StepHead';
import Icon from '../ui/Icon';
import { MillState } from '../ui/Row';
import AddMill from './AddMill';

/** One line for each mill. In the menu of a computer (`onPick`) only their names, in the sheet of the phone also how they run. */
export function MillChoices({ onPick }: { onPick?: () => void }) {
  const { V, mills } = useApp();
  const pick = (id: Id) => { openMill(id); onPick?.(); };
  return mills.map((m) => (
    <button key={m.id} className={onPick ? 'line' : 'choice'} data-wmill={m.id} aria-pressed={m.id === V.mill.id} onClick={() => pick(m.id)}>
      <span className="rad" />{onPick ? <span>{m.name}</span> : <Running id={m.id} name={m.name} />}
    </button>
  ));
}
function Running({ id, name }: { id: Id; name: string }) {
  const { viewOf, f } = useApp();
  const { snap, status } = viewOf(id);
  return <span style={{ flex: 1 }}>{name}<small style={{ display: 'flex', gap: 6 }}><MillState st={status} /> · {f.tn(snap.riceKg)}</small></span>;
}

/** The sheet on the phone: all mills together, one of them, or a new one. */
export default function MillSheet() {
  const { V, t } = useApp();
  return (
    <>
      <SheetTitle>{t('which')}</SheetTitle>
      <MillChoices />
      {V.many && <button className="choice" data-overview onClick={() => goTo('overview')}><Icon name="grid" /><span style={{ flex: 1 }}>{t('all')}<small>{t('pages').overview[1]}</small></span><Icon name="chev" className="ico chev" /></button>}
      <AddMill />
    </>
  );
}

/** The name of the open mill as a button. With one mill and nothing to add it is only its name. */
export function MillName({ className = 'millname' }: { className?: string }) {
  const { V } = useApp();
  if (!V.many && !V.owner) return <span className={className}>{V.mill.name}</span>;
  return <button className={className} data-millpick onClick={() => openSheet({ kind: 'mills' })}><span>{V.mill.name}</span><Icon name="chev" className="ico chev" /></button>;
}
