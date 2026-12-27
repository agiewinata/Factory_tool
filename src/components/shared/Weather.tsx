'use client';

// Can the paddy dry in the sun? One line with the answer; a tap on it shows the chance of rain for the next 12 hours.
import { useApp } from '@/lib/store';
import type { Mill } from '@/lib/types';
import { useForecast, type Forecast } from '@/lib/weather';
import { Hint } from '../ui/Layout';
import Icon from '../ui/Icon';
import PageLink from '../ui/PageLink';

export default function Weather() {
  const { V, t } = useApp();
  const mill = V.mills.find((m) => m.lat != null && m.lon != null);
  if (!mill && !V.owner) return null;
  return (
    <section className="sec" data-wx>
      <header><h2>{t('weather')}</h2></header>
      {mill ? <WeatherAt mill={mill} /> : <p className="empty">{t('wxNoLoc')} <PageLink to="mills" className="link">{t('wxSetLoc')}</PageLink></p>}
    </section>
  );
}

function WeatherAt({ mill }: { mill: Mill }) {
  const { V, t } = useApp();
  const w = useForecast(mill, V.now);
  if (w?.hours) return <NextHours mill={mill} hours={w.hours} />;
  return <p className="empty">{!w || w.busy ? '…' : t('wxErr')}</p>;
}

function NextHours({ mill, hours }: { mill: Mill; hours: NonNullable<Forecast['hours']> }) {
  const { V, t } = useApp();
  // The hour it is now in Jakarta, written like the hours of the forecast: 2026-12-24T14
  const thisHour = new Date(V.now).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 13).replace(' ', 'T');
  const from = Math.max(0, hours.time.findIndex((x) => x.slice(0, 13) >= thisHour));
  const rain = hours.rain.slice(from, from + 12).map((r) => r ?? 0);
  const clock = hours.time.slice(from, from + 12).map((x) => x.slice(11, 13));
  const wetFrom = rain.findIndex((r) => r >= 50);
  const answer = wetFrom === 0 ? t('wxWetNow') : wetFrom > 0 ? t('wxDryUntil')(clock[wetFrom]) : t('wxAllDry');
  const look = (r: number) => (r >= 50 ? 'wet' : r < 30 ? 'dry' : '');
  return (
    <details className="rows">
      <summary className="row"><Icon name={wetFrom === 0 ? 'rainy' : 'sunny'} /><span className="rm"><span className="rt">{answer}</span><span className="rs">{V.mills.length > 1 ? `${mill.name} · ` : ''}{t('wxMore')}</span></span></summary>
      <div className="rain">{rain.map((r, i) => <div key={i} className={look(r)}><b>{r}%</b><span>{clock[i]}</span></div>)}</div>
      <Hint>{t('wxSource')}</Hint>
    </details>
  );
}
