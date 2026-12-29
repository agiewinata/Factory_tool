'use client';

// The documents of a permit: open one, take one off, or add a PDF or photo.
import { useState } from 'react';
import { filesOf } from '@/lib/model';
import { hideRecord } from '@/lib/saves';
import { addDocument, downloadDocument } from '@/lib/saves-desk';
import { set, useApp } from '@/lib/store';
import type { FileInfo, Permit } from '@/lib/types';
import Icon from '../ui/Icon';

const MOST = 5;

export default function Documents({ permit, mayAdd }: { permit: Permit; mayAdd: boolean }) {
  const { data, t, f } = useApp();
  const [busy, setBusy] = useState(false);
  const files = filesOf(data, permit.id);
  if (permit._pending || (!files.length && !mayAdd)) return null;
  // A photo opens on top of the page; a PDF is saved, because a page must not run what someone uploaded.
  const open = (x: FileInfo) => (x.type.startsWith('image/') ? set({ photo: { id: x.id, path: `files/${x.id}`, title: x.name, by: `${permit.name} · ${f.when(x.created_at)}` } }) : downloadDocument(x));
  const add = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    await addDocument(permit.id, file);
    setBusy(false);
  };
  return (
    <div className="files">
      {files.map((x) => (
        <span key={x.id} className="file">
          <button data-file={x.id} onClick={() => open(x)}><Icon name={x.type.startsWith('image/') ? 'camera' : 'doc'} /><span>{x.name}</span></button>
          {mayAdd && <button className="gx" onClick={() => hideRecord('files', x.id)} aria-label={`${t('hide')}: ${x.name}`}><Icon name="x" /></button>}
        </span>
      ))}
      {mayAdd && files.length < MOST && (
        <label className="swap" style={{ cursor: 'pointer', gap: 6 }}>
          <Icon name="clip" />{busy ? t('docSending') : t('docAdd')}
          <input type="file" data-docin accept="application/pdf,image/*" hidden disabled={busy} onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      )}
    </div>
  );
}
