'use client';

// A scale photo, full screen. It shows when S.photo is set (see PhotoButton in Receipts.tsx).
import { useEffect, useState } from 'react';
import { set, useApp } from '@/lib/store';
import { photoUrl } from '@/lib/records';
import { isRetryable } from '@/lib/sync';
import type { Id } from '@/lib/types';
import Icon from '../ui/Icon';

const close = () => set({ photo: null });

export default function PhotoViewer({ path, id }: { path: string; id: Id }) {
  const { V, data, t, f } = useApp();
  // The purchase as it was when the photo was opened.
  const [r] = useState(() => data.buys.find((b) => b.id === id) || data.owedBuys?.find((b) => b.id === id));
  const [picture, setPicture] = useState('');
  const [note, setNote] = useState<'loading' | 'photoErr' | 'needSignal'>('loading');

  // Fetch the picture and show it once it is complete.
  const waiting = r?._photo;
  useEffect(() => {
    let open = true;
    const load = async () => {
      try {
        const src = waiting || (path ? await photoUrl(path) : null);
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={t('photoBtn')}>
      <div className="lbin">
        <div className="lbt">
          <span>{r ? `${V.farmerName(r.farmer_id)} · ${f.fmt(Number(r.gross_kg))} kg · ${f.when(r.created_at)}` : t('photoBtn')}</span>
          <button className="iconbtn" data-lbclose autoFocus onClick={close} aria-label={t('close')}><Icon name="x" /></button>
        </div>
        <div className="lbimg">{picture ? <img src={picture} alt={t('photoBtn')} /> : <span className="lab">{t(note)}</span>}</div>
        <p className="lab">{r && V.who(r.created_by) ? t('photoBy')(V.who(r.created_by)) : ''}</p>
      </div>
    </div>
  );
}
