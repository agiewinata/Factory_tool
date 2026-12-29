'use client';

// Can the paddy dry in the sun? The weather now, the temperature and the chance of rain for the next 12 hours, and the days after.
import type { CSSProperties } from 'react';
import { useApp } from '@/lib/store';
import { nextHours, useForecast, type Hour, type Weather as Forecast } from '@/lib/weather';
import { Empty } from '../ui/Layout';
import SkyIcon from './SkyIcon';

export default function Weather() {
  const { V, t } = useApp(), { mill } = V;
  const forecast = useForecast(mill, V.now);
  const none = mill.lat == null || mill.lon == null ? t('wxNoLoc') : !forecast || forecast.busy ? '…' : t('wxErr');
  return <div data-wx>{forecast?.weather ? <Sheet w={forecast.weather} /> : <Empty>{none}</Empty>}</div>;
}

function Sheet({ w }: { w: Forecast }) {
  const { V, t, f } = useApp(), { now } = w;
  const { hours, dry } = nextHours(w.hours, V.now);
  const at = (i: number) => `${Number(hours[i]?.at.slice(11, 13) ?? Number(hours[i - 1].at.slice(11, 13)) + 1)}.00`;
  const facts: [string, string][] = [[t('wxFeels'), `${f.fmt(now.feels)}°`], [t('wxHumid'), f.pct(now.humidity, 0)], [t('wxWind'), `${f.fmt(now.wind)} ${t('kmh')}`]];
  return (
    <div className="wx">
      <div className="now">
        <SkyIcon sky={now.sky} night={now.night} />
        <b data-wx-temp>{f.fmt(now.temp)}°</b>
        <span>{t('skies')[now.sky]}<small>{f.fmt(w.days[0].low)}° – {f.fmt(w.days[0].high)}°</small></span>
      </div>
      <p className="say"><span className={`dot ${dry ? '' : 'neg'}`} />{!dry ? t('wxNoDry') : dry.from ? t('wxDryFrom')(at(dry.from), at(dry.to)) : t('wxDryUntil')(at(dry.to))}</p>
      <Hours hours={hours} dry={dry} />
      <div className="e-leg">{dry && <span><i className="dry" />{t('wxDry')}</span>}<span><i />{t('wxWet')}</span></div>
      <div className="facts">{facts.map(([name, value]) => <div key={name}><span>{name}</span><b>{value}</b></div>)}</div>
      <Days days={w.days} />
      <p className="e-note">{t('wxSource')}</p>
    </div>
  );
}

const W = 600, TOP = 26, HIGH = 78;
/** The temperature as a line and, below it on its own scale, the chance of rain of each hour. The time to dry paddy is marked behind both. */
function Hours({ hours, dry }: { hours: Hour[]; dry: { from: number; to: number } | null }) {
  const { t, f } = useApp();
  const temps = hours.map((h) => h.temp), low = Math.min(...temps), high = Math.max(...temps), step = W / hours.length;
  const x = (i: number) => (i + 0.5) * step, y = (temp: number) => TOP + (1 - (temp - low) / Math.max(1, high - low)) * HIGH;
  const line = hours.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.temp).toFixed(1)}`).join(' ');
  const words = (h: Hour) => `${Number(h.at.slice(11, 13))}.00: ${f.fmt(h.temp)}°, ${t('wxRain').toLowerCase()} ${f.fmt(h.rain)}%`;
  const wide = (part: number) => `${(part / hours.length) * 100}%`;
  return (
    <div className="hours" role="img" aria-label={hours.map(words).join('; ')}>
      {dry && <span className="dry" style={{ left: wide(dry.from), width: wide(dry.to - dry.from) }} />}
      <svg viewBox={`0 0 ${W} ${TOP + HIGH + 12}`} preserveAspectRatio="none">
        <path className="under" d={`${line} L${x(hours.length - 1)} ${TOP + HIGH + 12} L${x(0)} ${TOP + HIGH + 12} Z`} /><path className="line" d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      {hours.map((h, i) => (
        <span key={h.at} className="hour" title={words(h)} style={{ left: wide(i), width: wide(1) }}>
          <b style={{ top: y(h.temp) } as CSSProperties} data-every={i % 2}>{f.fmt(h.temp)}°</b>
          <i style={{ '--r': `${Math.max(3, h.rain)}%`, animationDelay: `${i * 0.03}s` } as CSSProperties} data-wet={h.rain >= 50 || undefined} />
          <em>{f.fmt(h.rain)}%</em><small>{h.at.slice(11, 13)}</small>
        </span>
      ))}
    </div>
  );
}

/** The next days: rain, and from the coldest to the warmest. The bars share one scale. */
function Days({ days }: { days: Forecast['days'] }) {
  const { t, f } = useApp();
  const next = days.slice(1), low = Math.min(...next.map((d) => d.low)), wide = Math.max(1, Math.max(...next.map((d) => d.high)) - low);
  return (
    <div className="next">
      {next.map((d) => (
        <div key={d.day}>
          <span>{f.weekday(d.day)}</span><SkyIcon sky={d.sky} />
          <span className={d.rain >= 50 ? 'wet' : ''}>{t('wxRain')} {f.fmt(d.rain)}%</span>
          <span>{f.fmt(d.low)}°</span><span className="range"><i style={{ left: `${((d.low - low) / wide) * 100}%`, right: `${(1 - (d.high - low) / wide) * 100}%` }} /></span><b>{f.fmt(d.high)}°</b>
        </div>
      ))}
    </div>
  );
}
