// Warning signs: records that may be cheating or mistakes.
import type { Id, Mill, OrgData } from '../types';
import { live, memo, n, type Dated, type Hideable, type Rows } from './basics.ts';
import { isDelete } from './changes.ts';
import { dryRows } from './drying.ts';
import { millStock } from './mill.ts';
import { cashRows } from './money.ts';
import { dayKey } from './time.ts';
import { lotRows } from './toll.ts';

export interface Signal {
  id: string; kind: string; level: 'bad' | 'warn'; mill: Id | null; at: string; by?: Id | null;
  [detail: string]: any;
}

const CASH_SLACK = 10000; // differences under Rp10.000 (small change) are not raised
const hourJkt = (ts: string): number => new Date(Date.parse(ts) + 7 * 3600000).getUTCHours();

/**
 * Things that may be cheating or mistakes, worst first. Each:
 * { id, kind, level: 'bad' | 'warn', mill, at, by (user id), ...details }.
 * Worked out only from what this person may already read.
 */
export function signals(data: OrgData, mills: Mill[], now = Date.now()): Signal[] {
  return memo(data, 'sig|' + dayKey(now) + '|' + Math.floor(now / 600000) + '|' + mills.map((m) => m.id).join(','), () => signalsNow(data, mills, now));
}
function signalsNow(data: OrgData, mills: Mill[], now: number): Signal[] {
  const out: Signal[] = [];
  const ids = mills.map((m) => m.id);
  const week = now - 7 * 864e5, month = now - 30 * 864e5;
  const recent = (r: Dated) => Date.parse(r.created_at) >= week;
  // 1. cash short at the last count of each mill (two weeks)
  const seen = new Set<Id>();
  for (const c of cashRows(data, ids)) {
    if (seen.has(c.mill_id)) continue;
    seen.add(c.mill_id);
    if (c.diff != null && c.diff < -CASH_SLACK && Date.parse(c.created_at) >= now - 14 * 864e5) {
      out.push({ id: `cash:${c.id}`, kind: 'cashShort', level: 'bad', mill: c.mill_id, at: c.created_at, by: c.created_by, short: -c.diff, counted: n(c.counted_rp), expected: n(c.expected_rp) });
    }
  }
  for (const m of mills) {
    const stock = millStock(data, m.id);
    // 2. a recount came out short by more than 100 kg and 2% of what was there
    for (const a of live(data.adj).filter((x) => x.mill_id === m.id && n(x.kg) < 0 && Date.parse(x.created_at) >= month)) {
      const base = Math.max(0, (stock[a.item] || 0) - n(a.kg));
      if (-n(a.kg) >= 100 && -n(a.kg) >= base * 0.02) out.push({ id: `recount:${a.id}`, kind: 'recountShort', level: 'bad', mill: m.id, at: a.created_at, by: a.created_by, item: a.item, kg: -n(a.kg) });
    }
    // 3. rice per kg of paddy well under this mill's usual
    const runs = live(data.runs).filter((r) => r.mill_id === m.id && Date.parse(r.created_at) >= month && n(r.paddy_kg) > 0);
    if (runs.length >= 5) {
      const pk = runs.reduce((a, r) => a + n(r.paddy_kg), 0), rk = runs.reduce((a, r) => a + n(r.rice_kg), 0);
      const usual = (rk / pk) * 100;
      for (const r of runs.filter(recent)) {
        const y = (n(r.rice_kg) / n(r.paddy_kg)) * 100;
        if (y < usual - 3) out.push({ id: `yield:${r.id}`, kind: 'yieldDrop', level: 'bad', mill: m.id, at: r.created_at, by: r.created_by, yield: y, usual, lostKg: ((usual - y) / 100) * n(r.paddy_kg) });
      }
    }
    // 4. paddy bought well above this mill's usual price
    const buys = live(data.buys).filter((r) => r.mill_id === m.id && Date.parse(r.created_at) >= month);
    if (buys.length >= 5) {
      const kg = buys.reduce((a, r) => a + n(r.net_kg), 0);
      const usual = kg > 0 ? buys.reduce((a, r) => a + n(r.net_kg) * n(r.price_per_kg), 0) / kg : 0;
      for (const r of buys.filter(recent)) {
        if (usual > 0 && n(r.price_per_kg) > usual * 1.1) out.push({ id: `price:${r.id}`, kind: 'priceHigh', level: 'warn', mill: m.id, at: r.created_at, by: r.created_by, price: n(r.price_per_kg), usual, extraRp: (n(r.price_per_kg) - usual) * n(r.net_kg), farmerId: r.farmer_id });
      }
    }
    // 5. the same farmer, the same weight, the same day: maybe paid twice
    const key = new Map<string, Id>();
    for (const r of buys.filter(recent)) {
      const k = `${r.farmer_id}|${n(r.gross_kg)}|${dayKey(r.created_at)}`;
      if (key.has(k)) out.push({ id: `twice:${r.id}`, kind: 'twice', level: 'bad', mill: m.id, at: r.created_at, by: r.created_by, farmerId: r.farmer_id, kg: n(r.gross_kg), other: key.get(k) });
      else key.set(k, r.id);
    }
  }
  // 6. money records made at night (22:00 to 05:00), one alert per person per night
  const nights = new Map<string, Signal>();
  for (const [table, rows] of [['buys', data.buys], ['sales', data.sales], ['expenses', data.expenses], ['advances', data.advances]] as [string, Rows<Dated & Hideable & { mill_id: Id | null; created_by?: Id | null; _pending?: boolean }>][]) {
    for (const r of live(rows)) {
      if (r._pending || !recent(r) || (r.mill_id && !ids.includes(r.mill_id))) continue;
      const h = hourJkt(r.created_at);
      if (h >= 5 && h < 22) continue;
      const night = dayKey(Date.parse(r.created_at) - (h < 5 ? 864e5 : 0));
      const k = `${r.created_by}|${night}`;
      const v: Signal = nights.get(k) || { id: `night:${k}`, kind: 'night', level: 'warn', mill: r.mill_id || null, at: r.created_at, by: r.created_by, count: 0, tables: new Set() };
      v.count++; v.tables.add(table);
      if (r.created_at > v.at) v.at = r.created_at;
      nights.set(k, v);
    }
  }
  for (const v of nights.values()) out.push({ ...v, tables: [...v.tables] });
  // 7. one person hiding many records in a week (owners only: from the change history)
  const hides = new Map<Id | null, Signal>();
  for (const a of data.activity || []) {
    if (!isDelete(data, a) || Date.parse(a.at) < week) continue;
    const v: Signal = hides.get(a.user_id) || { id: `hides:${a.user_id}:${dayKey(now)}`, kind: 'manyHides', level: 'warn', mill: a.fields?.mill_id || null, at: a.at, by: a.user_id, count: 0 };
    v.count++;
    if (a.at > v.at) v.at = a.at;
    hides.set(a.user_id, v);
  }
  for (const v of hides.values()) if (v.count >= 3) out.push(v);
  out.push(...workSignals(data, ids, week, recent, now));
  const rank = { bad: 0, warn: 1 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (a.at < b.at ? 1 : -1));
}

/** Typed weights next to a scale that works, sales above a limit, paddy that is gone in the dryer, and too little rice for somebody else's paddy. */
function workSignals(data: OrgData, ids: Id[], week: number, recent: (r: Dated) => boolean, now: number): Signal[] {
  const here = <T extends Dated & Hideable & { mill_id: Id; _pending?: boolean }>(rows: Rows<T>) => live(rows).filter((r) => ids.includes(r.mill_id) && !r._pending && recent(r));
  // The scale of each mill, from the moment it was connected. One that has been silent for a week does not count.
  const scales = new Map(live(data.devices).filter((d) => d.kind === 'scale' && Date.parse(d.seen_at ?? '') >= week).map((d) => [d.mill_id, d.created_at]));
  const typed = new Map<string, Signal>();
  for (const r of [...here(data.buys).filter((b) => !b.replaces), ...here(data.tollLots)]) {
    if (r.weighed !== 'typed' || r.created_at < (scales.get(r.mill_id) ?? '9')) continue;
    const id = `typed:${r.created_by}:${dayKey(r.created_at)}`, sign = typed.get(id) ?? { id, kind: 'typedWeight', level: 'warn' as const, mill: r.mill_id, at: r.created_at, by: r.created_by, count: 0 };
    typed.set(id, { ...sign, count: sign.count + 1, at: r.created_at > sign.at ? r.created_at : sign.at });
  }
  return [
    ...typed.values(),
    ...here(data.sales).filter((s) => s.over_limit).map((s): Signal => ({ id: `over:${s.id}`, kind: 'overLimit', level: 'warn', mill: s.mill_id, at: s.created_at, by: s.created_by, buyerId: s.buyer_id, rp: n(s.total_rp) })),
    ...dryRows(data, now).filter((d) => ids.includes(d.mill_id) && d.lossy && Date.parse(d.done_at!) >= week).map((d): Signal => ({ id: `dryloss:${d.id}`, kind: 'dryLoss', level: 'bad', mill: d.mill_id, at: d.done_at!, by: d.created_by, kg: d.lostKg, pct: d.lostPct })),
    ...lotRows(data, now).filter((l) => ids.includes(l.mill_id) && l.terms?.rice_pct).flatMap((l) => l.runs.filter((r) => !r._pending && recent(r)).flatMap((r): Signal[] => {
      const short = (n(r.paddy_kg) * n(l.terms!.rice_pct)) / 100 - n(r.rice_kg);
      return short > n(r.paddy_kg) * 0.01 ? [{ id: `short:${r.id}`, kind: 'tollShort', level: 'bad', mill: l.mill_id, at: r.created_at, by: r.created_by, owner: l.who, kg: short }] : [];
    })),
  ];
}
