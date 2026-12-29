'use client';

// A photo, full screen: of a scale, a report or a document. It shows when S.photo is set (see PhotoButton.tsx).
import { useCallback, useEffect, useState } from 'react';
import { set, useApp, type OpenPhoto } from '@/lib/store';
import { fileUrl } from '@/lib/records';
import { isRetryable } from '@/lib/sync';
import Icon from '../ui/Icon';

export default function PhotoViewer({ path, waiting, title, by }: OpenPhoto) {
  const { t } = useApp();
  const [on, setOn] = useState(false); // fades in and out
  const [picture, setPicture] = useState('');
  const [note, setNote] = useState<'loading' | 'photoErr' | 'needSignal'>('loading');

  useEffect(() => {
    const frame = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Fetch the picture and show it once it is complete.
  useEffect(() => {
    let open = true;
    const load = async () => {
      try {
        const src = waiting || (path ? await fileUrl(path) : null);
        if (!src) throw new Error('none');
        const img = new Image();
        img.onload = () => { if (open) setPicture(src); };
        img.onerror = () => { if (open) setNote('photoErr'); };
        img.src = src;
      } catch (e) { if (open) setNote(isRetryable(e) ? 'needSignal' : 'photoErr'); }
    };
    load();
    return () => { open = false; };
  }, [path, waiting]);

  const close = useCallback(() => {
    setOn(false);
    setTimeout(() => set({ photo: null }), 250);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div className={on ? 'lb on' : 'lb'} role="dialog" aria-modal="true" aria-label={title}>
      <div className="lbin">
        <div className="lbt">
          <span>{title}</span>
          <button data-lbclose onClick={close} aria-label={t('close')}><Icon name="x" /></button>
        </div>
        <div className="lbimg">{picture ? <img src={picture} alt={title} /> : <span className="lab">{t(note)}</span>}</div>
        <p className="lab">{by}</p>
      </div>
    </div>
  );
}
