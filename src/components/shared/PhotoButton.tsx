'use client';

// The small camera that opens a photo, full screen (PhotoViewer.tsx).
import { set, useApp } from '@/lib/store';
import type { FileInfo, Id, Notice, Purchase } from '@/lib/types';
import Icon from '../ui/Icon';

/** The scale photo of a purchase, when it has one. */
export function PhotoButton({ r }: { r: Partial<Purchase> }) {
  const { V, t, f } = useApp();
  if (!r.id || !(r.photo || r._photo)) return null;
  const open = () => set({ photo: {
    id: r.id!, path: r.photo ? `photos/${r.photo}` : '', waiting: r._photo, by: t('photoBy')(V.who(r.created_by)),
    title: `${V.farmerName(r.farmer_id)} · ${f.fmt(Number(r.gross_kg))} kg · ${f.when(r.created_at!)}`,
  } });
  return <CameraButton id={r.id} open={open} />;
}

/** The photo that someone sent with a report. */
export function ReportPhoto({ r, photo }: { r: Notice; photo?: FileInfo }) {
  const { t, f } = useApp();
  if (!photo && !r._photo) return null;
  const open = () => set({ photo: { id: r.id, path: photo ? `files/${photo.id}` : '', waiting: r._photo, title: `${t('topics')[r.topic]} · ${f.when(r.created_at)}`, by: r.author } });
  return <CameraButton id={r.id} open={open} />;
}

function CameraButton({ id, open }: { id: Id; open: () => void }) {
  const { t } = useApp();
  return <button className="wa" data-photoid={id} onClick={open} aria-label={t('photoBtn')}><Icon name="camera" /></button>;
}
