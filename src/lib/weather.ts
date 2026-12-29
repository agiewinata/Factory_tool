// The weather at a mill, for drying paddy in the sun. From Open-Meteo (free, no account).
// Kept for 30 minutes for each place; after an error it tries again in 5 minutes.
import { useEffect, useSyncExternalStore } from 'react';
import type { Mill } from './types';

export type Sky = 'sun' | 'cloudy' | 'cloud' | 'fog' | 'rain' | 'storm';
export interface Hour { /** '2026-12-24T14' in Jakarta. */ at: string; temp: number; /** Chance of rain, 0 to 100. */ rain: number; sky: Sky }
export interface Weather {
  now: { temp: number; /** What it feels like. */ feels: number; humidity: number; wind: number; sky: Sky; night: boolean };
  hours: Hour[];
  days: { day: string; low: number; high: number; rain: number; sky: Sky }[];
}
export interface Forecast { at: number; busy?: boolean; weather?: Weather }

const MINUTE = 60000;
const kept = new Map<string, Forecast>();
const listeners = new Set<() => void>();

const placeOf = (lat: number, lon: number) => `${lat},${lon}`;
function keep(place: string, forecast: Forecast) {
  kept.set(place, forecast);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** The weather codes of the WMO, each up to this number: 0 is clear, 45 fog, 51 to 82 rain, 95 and up thunder. */
const SKIES: [number, Sky][] = [[1, 'sun'], [2, 'cloudy'], [3, 'cloud'], [48, 'fog'], [94, 'rain'], [99, 'storm']];
const skyOf = (code: number): Sky => SKIES.find(([upTo]) => code <= upTo)?.[1] ?? 'cloud';

const ASK = new URLSearchParams({
  current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
  hourly: 'temperature_2m,precipitation_probability,weather_code',
  daily: 'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code',
  forecast_days: '4', timezone: 'Asia/Jakarta',
});
/** The lists of the answer, one per kind of number, as one list of hours and one of days. */
export function readWeather({ current: c, hourly: h, daily: d }: any): Weather {
  return {
    now: { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, sky: skyOf(c.weather_code), night: !c.is_day },
    hours: h.time.map((time: string, i: number) => ({ at: time.slice(0, 13), temp: h.temperature_2m[i], rain: h.precipitation_probability[i] ?? 0, sky: skyOf(h.weather_code[i]) })),
    days: d.time.map((day: string, i: number) => ({ day, low: d.temperature_2m_min[i], high: d.temperature_2m_max[i], rain: d.precipitation_probability_max[i] ?? 0, sky: skyOf(d.weather_code[i]) })),
  };
}

async function loadWeather(lat: number, lon: number) {
  const place = placeOf(lat, lon), had = kept.get(place);
  if (had && (had.busy || Date.now() - had.at < 30 * MINUTE)) return;
  keep(place, { at: Date.now(), busy: true, weather: had?.weather }); // an older forecast covers days, so it stays on screen until a new one comes
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${Number(lat)}&longitude=${Number(lon)}&${ASK}`);
    if (!r.ok) throw new Error(String(r.status));
    keep(place, { at: Date.now(), weather: readWeather(await r.json()) });
  } catch {
    keep(place, { at: Date.now() - 25 * MINUTE, weather: had?.weather });
  }
}

/** The forecast at a mill; undefined until it starts loading. `now` is the time on screen, so an old forecast is loaded again. */
export function useForecast({ lat, lon }: Mill, now: number): Forecast | undefined {
  useEffect(() => { if (lat != null && lon != null) loadWeather(lat, lon); }, [lat, lon, now]);
  const read = () => (lat != null && lon != null ? kept.get(placeOf(lat, lon)) : undefined);
  return useSyncExternalStore(subscribe, read, read);
}

/** From this chance of rain on, the paddy should be under a roof. */
const WET = 50;
const hourOf = (h: Hour) => Number(h.at.slice(11, 13));
/** Good for drying: dry, and the sun is up. */
const isGood = (h: Hour) => h.rain < WET && hourOf(h) >= 7 && hourOf(h) < 17;
/** The next 12 hours, and which of them are the next good time to dry paddy: from hour `from` up to `to`. Null: none. */
export function nextHours(hours: Hour[], now: number): { hours: Hour[]; dry: { from: number; to: number } | null } {
  const thisHour = new Date(now).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 13).replace(' ', 'T');
  const start = Math.max(0, hours.findIndex((h) => h.at >= thisHour)), next = hours.slice(start, start + 12);
  const from = next.findIndex(isGood);
  if (from < 0) return { hours: next, dry: null };
  const end = next.findIndex((h, i) => i > from && !isGood(h));
  return { hours: next, dry: { from, to: end < 0 ? next.length : end } };
}
