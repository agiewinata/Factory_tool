'use client';

// Can the paddy dry in the sun? The chance of rain for the next 12 hours at the first mill with a location.
import { useApp } from '@/lib/store';
import { useForecast, type Forecast } from '@/lib/weather';
import type { Mill } from '@/lib/types';
import { Empty } from '../ui/Layout';

export default function Weather() {
  const { V, t } = useApp();
  const mill = V.mills.find((m) => m.lat != null && m.lon != null);
  return <div data-wx>{mill ? <WeatherAt mill={mill} /> : <Empty>{t('wxNoLoc')}</Empty>}</div>;
}

function WeatherAt({ mill }: { mill: Mill }) {
  const { V, t } = useApp();
  const w = useForecast(mill, V.now);
  if (w?.hours) return <NextHours mill={mill} hours={w.hours} />;
  return <Empty>{!w || w.busy ? '…' : t('wxErr')}</Empty>;
}

function NextHours({ mill, hours }: { mill: Mill; hours: NonNullable<Forecast['hours']> }) {
  const { V, t } = useApp();
  // The hour it is now in Jakarta, written like the hours of the forecast: 2026-12-24T14
  const thisHour = new Date(V.now).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 13).replace(' ', 'T');
  const from = Math.max(0, hours.time.findIndex((x) => x.slice(0, 13) >= thisHour));
  const rain = hours.rain.slice(from, from + 12).map((r) => r ?? 0);
  const clock = hours.time.slice(from, from + 12).map((x) => x.slice(11, 13));
  const wetFrom = rain.findIndex((r) => r >= 50);
  const look = (r: number, i: number) => (r < 30 && (wetFrom < 0 || i < wetFrom) ? 'dry' : r >= 50 ? 'wet' : '');
  return (
    <>
      <div className="e-hd">
        <span className="e-big">{wetFrom === 0 ? t('wxWetNow') : wetFrom > 0 ? t('wxDryUntil')(clock[wetFrom]) : t('wxAllDry')}</span>
        <span className="lab">{mill.name}</span>
      </div>
      <div className="e-wx" role="img" aria-label={t('wxWet')}>
        {rain.map((r, i) => <i key={i} className={look(r, i)} style={{ height: `${Math.max(8, r)}%`, animationDelay: `${i * 0.05}s` }} title={`${clock[i]}.00 ${r}%`} />)}
      </div>
      <div className="e-hrs">{clock.map((h) => <span key={h}>{h}</span>)}</div>
      <div className="e-leg">
        <span><i style={{ background: 'var(--grain)' }} />{t('wxDry')}</span><span><i style={{ background: 'var(--ink)' }} />{t('wxWet')}</span>
      </div>
      <p className="e-note">{t('wxSource')}</p>
    </>
  );
}
