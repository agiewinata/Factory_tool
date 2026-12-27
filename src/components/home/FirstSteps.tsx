'use client';

// For a new company: the three things to do first. It goes away once they are done, or once there are enough records.
import type { ReactNode } from 'react';
import { openForm, openSheet } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function FirstSteps() {
  const { V, data, t } = useApp();
  if (!V.owner) return null;
  const steps: { done: boolean; words: readonly [string, string, string]; run: () => void }[] = [
    { done: data.adj.length > 0 || data.runs.length > 0, words: t('firstStock'), run: () => openForm('stock') },
    { done: data.buys.length > 0, words: t('firstBuy'), run: () => openSheet({ kind: 'flow', flow: 'buy' }) },
    { done: data.members.length > 1, words: t('firstTeam'), run: () => openForm('invite') },
  ];
  if (steps.every((s) => s.done) || data.buys.length >= 5) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="sec">
      <header><h2>{t('firstT')}</h2></header>
      <ol className="steps">{steps.map((s, i) => <Step key={i} {...s} main={i === next} />)}</ol>
    </section>
  );
}
function Step({ done, words: [title, why, button], run, main }: { done: boolean; words: readonly [string, string, string]; run: () => void; main: boolean }): ReactNode {
  return (
    <li className={done ? 'done' : undefined}>
      <div><b>{title}</b>{!done && <><p className="lab">{why}</p><button className={main ? 'btn k' : 'btn'} onClick={run}>{button}</button></>}</div>
    </li>
  );
}
