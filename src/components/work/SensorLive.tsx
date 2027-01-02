'use client';

// What the sensor in a dryer says right now, the line of the water since the paddy went in, and when it will be dry enough.
import { useEffect, useState } from 'react';
import { DRY_ENOUGH, forecast, type DryRow } from '@/lib/model';
import { sensorSince } from '@/lib/records';
import { useApp } from '@/lib/store';
import type { Reading } from '@/lib/types';

const EVERY = 60000, OLD = 30 * 60000;

export default function SensorLive({ load }: { load: DryRow }) {
  const { t, f } = useApp();
  const [rows, setRows] = useState<Reading[] | null>(null), { mill_id, device_id, created_at } = load;
  useEffect(() => {
    let here = true;
    const look = () => { if (!document.hidden) sensorSince(mill_id, device_id!, created_at).then((got) => here && setRows(got), () => {}); };
    look();
    const timer = setInterval(look, EVERY);
    return () => { here = false; clearInterval(timer); };
  }, [mill_id, device_id, created_at]);
  const last = rows?.at(-1);
  if (!last) return <p className="e-note">{t('liveWait')}</p>;
  const { water, temp, hot, dry, hours } = forecast(rows!), isOld = Date.now() - Date.parse(last.at) > OLD;
  return (
    <div style={{ marginTop: 10 }} data-sensor>
      <div className="lines">
        {water != null && <div><span>{t('liveWater')}<small>{dry ? t('liveDry') : hours != null ? t('liveLeft')(t('hoursN')(f.fmt(hours, hours < 10 ? 1 : 0))) : ''}</small></span><b className={dry ? 'pos' : ''}>{f.pct(water)}</b></div>}
        {temp != null && <div><span>{t('liveTemp')}{hot && <small className="neg">{t('liveHot')}</small>}</span><b className={hot ? 'neg' : ''}>{f.fmt(temp, 1)} °C</b></div>}
      </div>
      <WaterLine rows={rows!} />
      {isOld && <p className="e-note wrn">{t('liveOld')(f.when(last.at))}</p>}
    </div>
  );
}

/** The water since the paddy went in, with a green line where it is dry enough. */
function WaterLine({ rows }: { rows: Reading[] }) {
  const { t } = useApp();
  const wet = rows.filter((r) => r.water_pct != null);
  if (wet.length < 2) return null;
  const from = Date.parse(wet[0].at), span = Date.parse(wet.at(-1)!.at) - from || 1, top = Math.max(...wet.map((r) => Number(r.water_pct))) + 0.5, low = DRY_ENOUGH - 1;
  const y = (pct: number) => ((top - pct) / (top - low)) * 100, path = wet.map((r, i) => `${i ? 'L' : 'M'}${(((Date.parse(r.at) - from) / span) * 100).toFixed(1)} ${y(Number(r.water_pct)).toFixed(1)}`).join('');
  return <svg className="drychart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={t('liveChart')}><line className="goal" x1="0" x2="100" y1={y(DRY_ENOUGH)} y2={y(DRY_ENOUGH)} /><path className="ln" d={path} /></svg>;
}
