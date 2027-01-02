'use client';

// The scale on the cable of this computer: choose the cable and the speed, and see what comes in. It only works with a key that was made on this computer.
import { useState, useSyncExternalStore } from 'react';
import { errMsg, toast } from '@/lib/actions';
import { BAUDS, cable, canReadScale, connectScale, disconnectScale, scaleLink } from '@/lib/scale';
import { useApp } from '@/lib/store';
import type { Device } from '@/lib/types';
import { Pick } from '../ui/Form';

export default function ScaleCable({ scales, keys }: { scales: Device[]; keys: Record<string, string> }) {
  const { t, f } = useApp(), now = useSyncExternalStore(cable.subscribe, cable.get, cable.get), link = scaleLink();
  const known = scales.filter((d) => keys[d.id] || link?.device === d.id), [picked, setPicked] = useState(''), [baud, setBaud] = useState(link?.baud ?? 9600);
  const device = known.find((d) => d.id === picked) ?? known[0];
  if (!canReadScale()) return <p className="lab" style={{ paddingTop: 12 }}>{t('devHereS')} {t('devNoSerial')}</p>;
  const connect = () => connectScale({ device: device!.id, key: keys[device!.id] ?? link!.key, baud }).catch((e) => { if (e?.name !== 'NotFoundError') toast(errMsg(e)); });
  return (
    <div style={{ paddingTop: 12 }}>
      <p className="lab">{t('devHereS')}</p>
      {now.on ? (
        <div className="lines" style={{ marginTop: 12 }}><div><span>{t('devHereOn')}<small>{now.problem ? t(now.problem) : now.still ? t('scaleStill') : t('scaleWait')}</small></span><b className={now.still ? 'pos' : ''}>{now.kg == null ? '–' : f.kilos(now.kg)}</b></div></div>
      ) : now.problem && <p className="ferr">{t(now.problem)}</p>}
      <div className="two" style={{ marginTop: 14 }}>
        {known.length > 1 && <Pick label={t('devKinds').scale} value={device!.id} options={known.map((d) => [d.id, d.name] as const)} onChange={(e) => setPicked(e.target.value)} />}
        <Pick label={t('devSpeed')} value={String(baud)} options={BAUDS.map((b) => [String(b), f.fmt(b)] as const)} onChange={(e) => setBaud(Number(e.target.value))} />
      </div>
      {!device && <p className="e-note">{t('devNoKey')}</p>}
      <div className="btns">
        <button className="pill k" disabled={!device} data-cable onClick={connect}>{t('devHereBtn')}</button>
        {(now.on || link) && <button className="swap" onClick={() => disconnectScale(true)}>{t('devHereOff')}</button>}
      </div>
    </div>
  );
}
