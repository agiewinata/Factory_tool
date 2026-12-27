'use client';

// A question that needs an answer first, like "Delete 4.820 kg of Pak Ujang?". It shows when S.ask is set (askFirst in lib/actions.ts).
import { useEffect, useRef } from 'react';
import { answer } from '@/lib/actions';
import { useBase } from '@/lib/store';

export default function AskBox() {
  const { S: { ask }, t } = useBase();
  const no = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (ask) no.current?.focus(); }, [ask]); // Enter by accident changes nothing
  if (!ask) return null;
  return (
    <div className="ask" onClick={(e) => { if (e.target === e.currentTarget) answer(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="ask-t">
        <h2 id="ask-t">{ask.title}</h2>
        {ask.text && <p className="lab">{ask.text}</p>}
        <div className="btns two">
          <button ref={no} className="btn" data-no onClick={() => answer(false)}>{ask.no ?? t('cancel')}</button>
          <button className={ask.bad ? 'btn bad' : 'btn k'} data-yes onClick={() => answer(true)}>{ask.yes}</button>
        </div>
      </div>
    </div>
  );
}
