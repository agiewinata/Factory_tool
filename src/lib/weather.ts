// The chance of rain, for drying paddy in the sun. From Open-Meteo (free, no account).
// Kept for 30 minutes for each place; after an error it tries again in 5 minutes.
import { useEffect, useSyncExternalStore } from 'react';
import type { Mill } from './types';

export interface Forecast {
  at: number;
  busy?: boolean;
  /** The hours, as '2026-12-24T14:00' in Jakarta, and the chance of rain in each (0 to 100). */
  hours?: { time: string[]; rain: (number | null)[] };
}
const MINUTE = 60000;
const kept = new Map<string, Forecast>();
const listeners = new Set<() => void>();

const placeOf = (lat: number, lon: number) => `${lat},${lon}`;
function keep(place: string, forecast: Forecast) {
  kept.set(place, forecast);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

async function loadWeather(lat: number, lon: number) {
  const place = placeOf(lat, lon), had = kept.get(place);
  if (had && (had.busy || Date.now() - had.at < 30 * MINUTE)) return;
  keep(place, { at: Date.now(), busy: true, hours: had?.hours }); // an older forecast covers two days, so it stays on screen until a new one comes
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${Number(lat)}&longitude=${Number(lon)}&hourly=precipitation_probability&forecast_days=2&timezone=Asia%2FJakarta`);
    if (!r.ok) throw new Error(String(r.status));
    const { hourly } = await r.json();
    keep(place, { at: Date.now(), hours: { time: hourly.time, rain: hourly.precipitation_probability } });
  } catch {
    keep(place, { at: Date.now() - 25 * MINUTE, hours: had?.hours });
  }
}

/** The forecast at a mill; undefined until it starts loading. `now` is the time on screen, so an old forecast is loaded again. */
export function useForecast({ lat, lon }: Mill, now: number): Forecast | undefined {
  useEffect(() => { if (lat != null && lon != null) loadWeather(lat, lon); }, [lat, lon, now]);
  const read = () => (lat != null && lon != null ? kept.get(placeOf(lat, lon)) : undefined);
  return useSyncExternalStore(subscribe, read, read);
}
