'use client';

// Scales and dryer sensors: what is connected, the key that each one sends its numbers with, and the scale on the cable of this computer.
import { useState } from 'react';
import ScaleCable from '@/components/work/ScaleCable';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { toast } from '@/lib/actions';
import { addDevice, makeKey, takeOffDevice } from '@/lib/saves-work';
import { useApp } from '@/lib/store';
import type { Device } from '@/lib/types';

const KINDS = ['scale', 'dryer'] as const, LIVE = 2 * 60000;

export default function DevicesPage() {
  const { data, t } = useApp(), devices = data.devices.filter((d) => !d.deleted_at);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const scales = devices.filter((d) => d.kind === 'scale');
  const newKey = async (d: Device) => { const key = (!d.seen_at || confirm(t('devKeyQ'))) && (await makeKey(d.id)); if (key) setKeys((old) => ({ ...old, [d.id]: key })); };
  return (
    <Page name="devices">
      <Heading>{t('devList')}</Heading>
      {devices.map((d) => <DeviceLine key={d.id} d={d} code={keys[d.id]} onKey={() => newKey(d)} />)}
      {!devices.length && <Empty>{t('devNone')}</Empty>}
      <Heading>{t('devAdd')}</Heading>
      <SaveForm name="device" plain onSave={addDevice}>
        <Pick name="kind" label={t('devKind')} options={KINDS.map((k) => [k, t('devKinds')[k]] as const)} />
        <Field name="name" label={t('devName')} required maxLength={60} />
        <button className="pill k" type="submit">{t('devSave')}</button>
      </SaveForm>
      {scales.length > 0 && <><Heading>{t('devHere')}</Heading><ScaleCable scales={scales} keys={keys} /></>}
      <Heading>{t('devOther')}</Heading>
      <p className="lab" style={{ paddingTop: 12 }}>{t('devOtherS')}</p>
      <div className="keybox"><code>{`POST ${location.origin}/api/readings\nAuthorization: Bearer giling_...\n{ "temp_c": 41.5, "water_pct": 18.2 }`}</code></div>
      <p className="e-note">{t('devHint')}</p>
    </Page>
  );
}

/** One device: when it last sent something, and its key right after it was made. */
function DeviceLine({ d, code, onKey }: { d: Device; code?: string; onKey: () => void }) {
  const { V, t, f } = useApp(), live = !!d.seen_at && V.now - Date.parse(d.seen_at) < LIVE;
  return (
    <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }} data-device={d.id}>
      <div className="main">
        <div className="t">{d.name}</div>
        <div className="s">{t('devKinds')[d.kind]}<span className={live ? 'pos' : ''}>· {live ? t('devLive') : d.seen_at ? t('devSeen')(f.when(d.seen_at)) : t('devNever')}</span></div>
      </div>
      <button className="swap" data-newkey={d.id} onClick={onKey}>{t(d.seen_at || code ? 'devKeyAgain' : 'devKey')}</button>
      <button className="swap" data-takeoff={d.id} onClick={() => takeOffDevice(d.id)}>{t('remove')}</button>
      {code && (
        <div className="keybox" style={{ flexBasis: '100%', margin: '4px 0 0' }}>
          <b>{t('devKeyT')}</b><code data-key>{code}</code>
          <p className="e-note" style={{ marginTop: 0 }}>{t('devKeyS')}</p>
          <button className="pill o sm" style={{ marginTop: 10 }} onClick={() => navigator.clipboard.writeText(code).then(() => toast(t('devCopied')), () => {})}>{t('devCopy')}</button>
        </div>
      )}
    </div>
  );
}
