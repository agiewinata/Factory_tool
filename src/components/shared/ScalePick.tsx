'use client';

// The weight straight from the scale of the mill: the loaded truck, and after unloading the empty one. Only the paddy between them counts.
// Loaded trucks stay listed on this phone until their empty weight is there, so several can wait at once.
import { useEffect, useState } from 'react';
import { clock } from '@/lib/model';
import { scalesNow } from '@/lib/records';
import { saved } from '@/lib/storage';
import { useApp } from '@/lib/store';
import type { Id, Reading } from '@/lib/types';
import Icon from '../ui/Icon';

/** A weight from the scale, with what the server kept of it. */
export interface Weighing { kg: number; reading: Id; tare: Id | null }
interface Full { id: Id; kg: number; at: string; mill: Id }

const KEY = 'giling:trucks', HOURS = 12 * 3600000, EVERY = 1000;
const waiting = (mill: Id) => saved.get<Full[]>(KEY, []).filter((x) => x.mill === mill && Date.now() - Date.parse(x.at) < HOURS);
/** The scale of the open mill, when one is connected. */
export const useScale = () => useApp().data.devices.some((d) => d.kind === 'scale' && !d.deleted_at);

export default function ScalePick({ onWeight }: { onWeight: (w: Weighing) => void }) {
  const { V, data, t, f } = useApp(), mill = V.mill.id;
  const [now, setNow] = useState<Reading | null>(null), [full, setFull] = useState(() => waiting(mill)), [err, setErr] = useState('');
  const isUnloaded = full.length > 0;
  useEffect(() => {
    let here = true;
    const look = () => { if (!document.hidden) scalesNow(mill, isUnloaded).then((rows) => here && setNow(rows[0] ?? null), () => here && setNow(null)); };
    look();
    const timer = setInterval(look, EVERY);
    return () => { here = false; clearInterval(timer); };
  }, [mill, isUnloaded]);
  const keep = (list: Full[]) => { saved.set(KEY, [...saved.get<Full[]>(KEY, []).filter((x) => x.mill !== mill), ...list].slice(-20)); setFull(list); };
  const still = !!now?.stable && Number(now.kg) > 0, kg = Number(now?.kg ?? 0);
  const empty = (truck: Full) => {
    const net = Math.round((truck.kg - kg) * 10) / 10;
    if (!(net > 0)) { setErr(t('scaleSmall')); return; }
    keep(full.filter((x) => x.id !== truck.id));
    onWeight({ kg: net, reading: truck.id, tare: now!.id });
  };
  const name = data.devices.find((d) => d.id === now?.device_id)?.name ?? t('devKinds').scale;
  return (
    <div className="scalebox" data-scale>
      <div className="now"><Icon name="scale" /><span>{now ? t('scaleNow')(name) : t('scaleNone')}</span>{now && <b className={still ? 'pos' : ''}>{f.fmt(kg)} kg<small>{still ? t('scaleStill') : t('scaleWait')}</small></b>}</div>
      {full.map((truck) => (
        <div key={truck.id} className="truck">
          <span>{t('scaleFull')} <b>{f.fmt(truck.kg)} kg</b><small>{clock(truck.at)}</small></span>
          <button type="button" className="pill k sm" data-empty disabled={!still} onClick={() => empty(truck)}>{t('scaleEmpty')}</button>
          <button type="button" className="gx" aria-label={t('scaleAgain')} onClick={() => keep(full.filter((x) => x.id !== truck.id))}><Icon name="x" /></button>
        </div>
      ))}
      <div className="acts">
        <button type="button" className="pill o sm" data-full disabled={!still} onClick={() => { setErr(''); keep([...full, { id: now!.id, kg, at: now!.at, mill }]); }}>{t('scaleFull')}</button>
        <button type="button" className="swap" data-whole disabled={!still} onClick={() => onWeight({ kg, reading: now!.id, tare: null })}>{t('scaleWhole')}</button>
      </div>
      <p className={err ? 'ferr' : 'e-note'}>{err || t('scaleHint')}</p>
    </div>
  );
}
