// All the sums live here, in one place, with no screen code, so they can be tested.
// Input is the raw records; output is what the screens show.

export const TZ = 'Asia/Jakarta';
const DAY = 86400000;
const n = (v) => (v == null || v === '' ? 0 : Number(v));
const live = (rows) => (rows || []).filter((r) => !r.deleted_at);

/** 'YYYY-MM-DD' of a moment, in Jakarta time. */
export function dayKey(ts) {
  return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ });
}
/** Hour 0-23 in Jakarta time. */
export function hourOf(ts) {
  return Number(new Date(ts).toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false })) % 24;
}
/** 'HH.MM' in Jakarta time. */
export function clock(ts) {
  return new Date(ts).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.');
}
/** Day key `k` days before the day key `day`. */
export function addDays(day, k) {
  const d = new Date(day + 'T12:00:00Z');
  return new Date(d.getTime() + k * DAY).toISOString().slice(0, 10);
}
/** Whole days from day key a to day key b. */
export function daysBetween(a, b) {
  return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / DAY);
}

// ------------------------------------------------------------ the core sums

/**
 * Profit or loss on one kg of rice.
 * profit per kg = selling price + by-products - paddy price / yield - milling cost
 * c = { paddy, yield (percent), sell, proc, byp }
 */
export function margin(c) {
  if (!c || !(n(c.yield) > 0) || c.paddy == null || c.sell == null) return null;
  return n(c.sell) + n(c.byp) - n(c.paddy) / (n(c.yield) / 100) - n(c.proc);
}
/** Highest paddy price that still breaks even: (sell + by-products - milling cost) x yield. */
export function breakEven(c) {
  if (!c || !(n(c.yield) > 0) || c.sell == null) return null;
  return ((n(c.sell) + n(c.byp) - n(c.proc)) * n(c.yield)) / 100;
}
/** Cost of one kg of rice: paddy / yield + milling cost. */
export function costPerKg(c) {
  if (!c || !(n(c.yield) > 0) || c.paddy == null) return null;
  return n(c.paddy) / (n(c.yield) / 100) + n(c.proc);
}
/** 'buy', 'wait' or 'even', with Rp60 per kg either side counted as break-even. */
export function verdict(g) {
  if (g == null) return null;
  return g > 60 ? 'buy' : g < -60 ? 'wait' : 'even';
}
/** Weighted average price; null when there is nothing to average. */
export function avgPrice(rows, kgKey = 'kg', priceKey = 'price_per_kg') {
  let kg = 0, rp = 0;
  for (const r of rows) { kg += n(r[kgKey]); rp += n(r[kgKey]) * n(r[priceKey]); }
  return kg > 0 ? rp / kg : null;
}

// ------------------------------------------------------------ per mill

const inMill = (rows, id) => live(rows).filter((r) => r.mill_id === id);
const onDay = (rows, day) => rows.filter((r) => dayKey(r.created_at) === day);
const inWindow = (rows, from, to) => rows.filter((r) => { const d = dayKey(r.created_at); return d >= from && d <= to; });
const riceSales = (rows) => rows.filter((r) => (r.item || 'rice') === 'rice');

/** Prices and yield over the 30 days up to `day` (the numbers the profit sums use). */
export function millTerms(data, mill, day, days = 30) {
  const from = addDays(day, -(days - 1));
  const buys = inWindow(inMill(data.buys, mill.id), from, day);
  const runs = inWindow(inMill(data.runs, mill.id), from, day);
  const sales = riceSales(inWindow(inMill(data.sales, mill.id), from, day));
  const pk = runs.reduce((a, r) => a + n(r.paddy_kg), 0);
  const rk = runs.reduce((a, r) => a + n(r.rice_kg), 0);
  return {
    paddy: avgPrice(buys, 'net_kg'),
    sell: avgPrice(sales),
    yield: pk > 0 ? (rk / pk) * 100 : null,
    proc: n(mill.milling_cost_per_kg),
    byp: n(mill.byproduct_per_kg),
  };
}

/** Profit for one mill on one day: rice milled that day x profit per kg at that time's prices. */
export function dayProfit(data, mill, day) {
  const rice = onDay(inMill(data.runs, mill.id), day).reduce((a, r) => a + n(r.rice_kg), 0);
  if (!rice) return 0;
  const g = margin(millTerms(data, mill, day));
  return g == null ? null : rice * g;
}

/** Stock per item in kg: what the server added up, plus records still waiting to be sent. */
export function millStock(data, millId) {
  const s = { paddy: 0, rice: 0, broken: 0, bran: 0, husk: 0 };
  for (const r of data.stock || []) if (r.mill_id === millId && r.item in s) s[r.item] += n(r.kg);
  for (const r of inMill(data.buys, millId)) if (r._pending) s.paddy += n(r.net_kg);
  for (const r of inMill(data.runs, millId)) if (r._pending) {
    s.paddy -= n(r.paddy_kg); s.rice += n(r.rice_kg); s.broken += n(r.broken_kg); s.bran += n(r.bran_kg); s.husk += n(r.husk_kg);
  }
  for (const r of inMill(data.sales, millId)) if (r._pending && (r.item || 'rice') in s) s[r.item || 'rice'] -= n(r.kg);
  return s;
}

/** Rice made today, cumulative by hour (for the little line on each mill card). */
export function riceByHour(data, millId, day) {
  const h = Array(24).fill(0);
  for (const r of onDay(inMill(data.runs, millId), day)) h[hourOf(r.created_at)] += n(r.rice_kg);
  for (let i = 1; i < 24; i++) h[i] += h[i - 1];
  return h;
}

export function machineState(m, day) {
  const since = Math.max(0, daysBetween(m.last_service_on, day));
  const frac = since / Math.max(1, n(m.service_every_days));
  return { id: m.id, name: m.name, since, every: n(m.service_every_days), frac, state: frac >= 1 ? 'due' : frac >= 0.85 ? 'soon' : 'ok' };
}

/** Everything one mill card and the mill screen need. */
export function millSnapshot(data, mill, now = Date.now()) {
  const day = dayKey(now);
  const buysT = onDay(inMill(data.buys, mill.id), day);
  const runsT = onDay(inMill(data.runs, mill.id), day);
  const salesT = onDay(inMill(data.sales, mill.id), day);
  const terms = millTerms(data, mill, day);
  const riceKg = runsT.reduce((a, r) => a + n(r.rice_kg), 0);
  const paddyMilled = runsT.reduce((a, r) => a + n(r.paddy_kg), 0);
  const g = margin(terms);
  const ranRecently = live(data.runs).some((r) => r.mill_id === mill.id && now - new Date(r.created_at) < 3 * 3600000);
  const lastQ = [...inMill(data.runs, mill.id)].filter((r) => r.head_rice_pct != null || r.broken_pct != null)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null;
  return {
    id: mill.id,
    name: mill.name,
    cap: n(mill.capacity_t_day),
    mill,
    day,
    terms,
    margin: g,
    breakEven: breakEven(terms),
    cost: costPerKg(terms),
    riceKg,
    paddyInKg: buysT.reduce((a, r) => a + n(r.net_kg), 0),
    paddyMilledKg: paddyMilled,
    yieldToday: paddyMilled > 0 ? (riceKg / paddyMilled) * 100 : null,
    shippedKg: riceSales(salesT).reduce((a, r) => a + n(r.kg), 0),
    profitToday: riceKg ? (g == null ? null : riceKg * g) : 0,
    running: riceKg > 0 || ranRecently,
    stock: millStock(data, mill.id),
    hours: riceByHour(data, mill.id, day),
    buysToday: buysT.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    farmersToday: new Set(buysT.map((r) => r.farmer_id)).size,
    machines: live(data.machines).filter((m) => m.mill_id === mill.id).map((m) => machineState(m, day)),
    quality: lastQ,
  };
}

// ------------------------------------------------------------ across mills

/** Profit per day for the last `days` days, oldest first. Each entry: { day, value } (value null = prices missing). */
export function profitDays(data, mills, now = Date.now(), days = 7) {
  const today = dayKey(now);
  const out = [];
  for (let k = days - 1; k >= 0; k--) {
    const day = addDays(today, -k);
    let v = 0, missing = false, any = false;
    for (const m of mills) {
      const p = dayProfit(data, m, day);
      if (p == null) missing = true; else { v += p; if (p) any = true; }
    }
    out.push({ day, value: missing && !any ? null : v, active: any });
  }
  return out;
}

/** Average paddy price paid per day, last `days` days (null on days with no purchases). */
export function paddyPriceDays(data, millIds, now = Date.now(), days = 30) {
  const today = dayKey(now);
  const buys = live(data.buys).filter((r) => millIds.includes(r.mill_id));
  const out = [];
  for (let k = days - 1; k >= 0; k--) {
    const day = addDays(today, -k);
    out.push({ day, price: avgPrice(onDay(buys, day), 'net_kg') });
  }
  return out;
}

/** Milling yield from each farmer's paddy over the last `days` days, best first. */
export function farmerRanking(data, millIds, now = Date.now(), days = 30) {
  const today = dayKey(now), from = addDays(today, -(days - 1));
  const by = new Map();
  for (const r of inWindow(live(data.runs).filter((r) => millIds.includes(r.mill_id) && r.farmer_id), from, today)) {
    const x = by.get(r.farmer_id) || { paddy: 0, rice: 0, runs: 0 };
    x.paddy += n(r.paddy_kg); x.rice += n(r.rice_kg); x.runs++;
    by.set(r.farmer_id, x);
  }
  const names = new Map(live(data.farmers).map((f) => [f.id, f]));
  return [...by.entries()]
    .filter(([id]) => names.has(id))
    .map(([id, x]) => ({ id, name: names.get(id).name, village: names.get(id).village || '', yield: (x.rice / x.paddy) * 100, paddyKg: x.paddy, runs: x.runs }))
    .sort((a, b) => b.yield - a.yield);
}

/** Trucks that came in and have not been weighed yet. */
export function gateQueue(data, millIds, now = Date.now()) {
  const since = now - 2 * DAY;
  return live(data.gate)
    .filter((v) => millIds.includes(v.mill_id) && !v.done_at && new Date(v.arrived_at) > since)
    .map((v) => ({ ...v, waitMin: Math.max(0, Math.floor((now - new Date(v.arrived_at)) / 60000)) }))
    .sort((a, b) => b.waitMin - a.waitMin);
}

/**
 * This month's tax estimate from the amounts the owner typed in.
 * PPh 21, 23 and 25 for a month are paid by the 15th and reported by the 20th of the next month.
 * Rice and paddy are basic staples, so there is no VAT on them.
 */
export function taxMonth(settings, now = Date.now()) {
  const today = dayKey(now);
  const [y, m, d] = today.split('-').map(Number);
  const pad = (x) => String(x).padStart(2, '0');
  // Up to the 15th, the payment that is coming is last month's; after that, this month's.
  const late = d > 15;
  const py = late ? y : m === 1 ? y - 1 : y, pm = late ? m : m === 1 ? 12 : m - 1; // the month being taxed
  const dy = pm === 12 ? py + 1 : py, dm = pm === 12 ? 1 : pm + 1; // the month it is paid in
  const payBy = `${dy}-${pad(dm)}-15`, reportBy = `${dy}-${pad(dm)}-20`;
  const s = settings || {};
  const items = [
    { key: 'pph25', rp: n(s.pph25_monthly) },
    { key: 'pph21', rp: n(s.pph21_monthly) },
    { key: 'pph23', rp: n(s.pph23_monthly) },
    { key: 'ppn', rp: 0 },
  ];
  return { month: pm, year: py, items, total: items.reduce((a, x) => a + x.rp, 0), payBy, reportBy, daysLeft: daysBetween(today, payBy) };
}

/** Today's events across mills, newest last. */
export function timeline(data, mills, now = Date.now()) {
  const day = dayKey(now), ids = mills.map((m) => m.id), name = new Map(mills.map((m) => [m.id, m.name]));
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const ev = [];
  for (const v of onDay(live(data.gate), day)) if (ids.includes(v.mill_id)) ev.push({ at: v.arrived_at || v.created_at, kind: 'truck', mill: name.get(v.mill_id), plate: v.plate, who: farmers.get(v.farmer_id) || '', pending: !!v._pending });
  for (const r of onDay(live(data.buys), day)) if (ids.includes(r.mill_id)) ev.push({ at: r.created_at, kind: 'buy', mill: name.get(r.mill_id), kg: n(r.net_kg), who: farmers.get(r.farmer_id) || '', pending: !!r._pending });
  for (const r of onDay(live(data.runs), day)) if (ids.includes(r.mill_id)) ev.push({ at: r.created_at, kind: 'mill', mill: name.get(r.mill_id), kg: n(r.rice_kg), yield: (n(r.rice_kg) / n(r.paddy_kg)) * 100, pending: !!r._pending });
  for (const r of onDay(live(data.sales), day)) if (ids.includes(r.mill_id)) ev.push({ at: r.created_at, kind: 'sell', mill: name.get(r.mill_id), kg: n(r.kg), item: r.item || 'rice', who: buyers.get(r.buyer_id) || '', pending: !!r._pending });
  return ev.sort((a, b) => (a.at < b.at ? -1 : 1));
}

/** Things that need a look, worst first. Each: { mill, level: 'bad' | 'warn', kind, ... }. */
export function alerts(data, snaps, tax, now = Date.now()) {
  const out = [];
  for (const s of snaps) {
    if (s.margin != null && s.margin < -60 && (s.running || s.paddyInKg > 0)) out.push({ id: `loss:${s.id}`, mill: s.id, millName: s.name, level: 'bad', kind: 'loss', perKg: -s.margin, paddy: s.terms.paddy, breakEven: s.breakEven });
    for (const m of s.machines) {
      if (m.state === 'due') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'bad', kind: 'service', machine: m.name, since: m.since, every: m.every });
      else if (m.state === 'soon') out.push({ id: `mach:${m.id}:${m.since}`, mill: s.id, millName: s.name, level: 'warn', kind: 'serviceSoon', machine: m.name, since: m.since, every: m.every });
    }
    if (s.stock.paddy < -0.05 || s.stock.rice < -0.05) out.push({ id: `stock:${s.id}`, mill: s.id, millName: s.name, level: 'warn', kind: 'negStock' });
  }
  for (const v of gateQueue(data, snaps.map((s) => s.id), now)) {
    if (v.waitMin >= 60) out.push({ id: `gate:${v.id}`, mill: v.mill_id, millName: snaps.find((s) => s.id === v.mill_id)?.name, level: 'warn', kind: 'truckWait', plate: v.plate, minutes: v.waitMin });
  }
  if (tax && tax.total > 0 && tax.daysLeft <= 5) out.push({ id: `tax:${tax.payBy}`, mill: null, level: tax.daysLeft <= 1 ? 'bad' : 'warn', kind: 'tax', days: tax.daysLeft, total: tax.total });
  const rank = { bad: 0, warn: 1 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Which roles may do what on screen. The database enforces the same rules. */
export const CAN = {
  money: ['owner', 'manager', 'accountant', 'viewer'],
  buy: ['owner', 'manager', 'clerk'],
  mill: ['owner', 'manager', 'operator'],
  sell: ['owner', 'manager'],
  service: ['owner', 'manager', 'operator'],
  hide: ['owner', 'manager'],
  settings: ['owner'],
  tax: ['owner', 'accountant'],
  stock: ['owner', 'manager', 'operator', 'accountant', 'viewer'],
  adjust: ['owner', 'manager'],
};
/** The roles a person holds for a mill, from their membership rows. */
export function rolesFor(memberships, email, orgId, millId) {
  return live(memberships).filter((m) => m.org_id === orgId && m.email === email && (m.mill_id == null || m.mill_id === millId)).map((m) => m.role);
}
export const can = (roles, what) => roles.some((r) => CAN[what].includes(r));
