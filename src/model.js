// All the sums live here, in one place, with no screen code, so they can be tested.
// Input is the raw records; output is what the screens show.

export const TZ = 'Asia/Jakarta';
const DAY = 86400000;
const n = (v) => (v == null || v === '' ? 0 : Number(v));
const live = (rows) => (rows || []).filter((r) => !r.deleted_at);

// Jakarta has been UTC+7 all year, with no summer time, since 1964, so a fixed offset is exact
// and thousands of times faster than asking the browser's time-zone database for every record.
const JKT = 7 * 3600000;
const ms = (ts) => (typeof ts === 'number' ? ts : ts instanceof Date ? ts.getTime() : Date.parse(ts));
/** 'YYYY-MM-DD' of a moment, in Jakarta time. */
export function dayKey(ts) {
  return new Date(ms(ts) + JKT).toISOString().slice(0, 10);
}
/** Hour 0-23 in Jakarta time. */
export function hourOf(ts) {
  return new Date(ms(ts) + JKT).getUTCHours();
}
/** 'HH.MM' in Jakarta time. */
export function clock(ts) {
  const d = new Date(ms(ts) + JKT);
  return String(d.getUTCHours()).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0');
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
// Each record's day is worked out once and remembered.
const DAYS = new WeakMap();
const dk = (r) => { let v = DAYS.get(r); if (v === undefined) { v = dayKey(r.created_at); DAYS.set(r, v); } return v; };
const onDay = (rows, day) => rows.filter((r) => dk(r) === day);
const inWindow = (rows, from, to) => rows.filter((r) => { const d = dk(r); return d >= from && d <= to; });
const riceSales = (rows) => rows.filter((r) => (r.item || 'rice') === 'rice');

// Daily totals per mill, added up once for each set of records: mill -> day -> totals.
const BUCKETS = new WeakMap();
const emptyDay = () => ({ buyKg: 0, buyRp: 0, paddyKg: 0, riceKg: 0, saleKg: 0, saleRp: 0 });
function buckets(data) {
  let b = BUCKETS.get(data);
  if (b) return b;
  b = new Map();
  const at = (r) => {
    let m = b.get(r.mill_id);
    if (!m) b.set(r.mill_id, (m = new Map()));
    const d = dk(r);
    let x = m.get(d);
    if (!x) m.set(d, (x = emptyDay()));
    return x;
  };
  for (const r of live(data.buys)) { const x = at(r); x.buyKg += n(r.net_kg); x.buyRp += n(r.net_kg) * n(r.price_per_kg); }
  for (const r of live(data.runs)) { const x = at(r); x.paddyKg += n(r.paddy_kg); x.riceKg += n(r.rice_kg); }
  for (const r of live(data.sales)) if ((r.item || 'rice') === 'rice') { const x = at(r); x.saleKg += n(r.kg); x.saleRp += n(r.kg) * n(r.price_per_kg); }
  BUCKETS.set(data, b);
  return b;
}
const NONE = emptyDay();
const dayOf = (data, millId, day) => buckets(data).get(millId)?.get(day) || NONE;
/** Totals for the `days` days ending on `day`. */
function windowSum(data, millIds, day, days) {
  const s = emptyDay();
  for (let k = 0; k < days; k++) {
    const d = addDays(day, -k);
    for (const id of millIds) { const x = dayOf(data, id, d); for (const f in s) s[f] += x[f]; }
  }
  return s;
}

/** Prices and yield over the 30 days up to `day` (the numbers the profit sums use). */
export function millTerms(data, mill, day, days = 30) {
  const w = windowSum(data, [mill.id], day, days);
  return {
    paddy: w.buyKg > 0 ? w.buyRp / w.buyKg : null,
    sell: w.saleKg > 0 ? w.saleRp / w.saleKg : null,
    yield: w.paddyKg > 0 ? (w.riceKg / w.paddyKg) * 100 : null,
    proc: n(mill.milling_cost_per_kg),
    byp: n(mill.byproduct_per_kg),
  };
}

/** Profit for one mill on one day: rice milled that day x profit per kg at that time's prices. */
export function dayProfit(data, mill, day) {
  const rice = dayOf(data, mill.id, day).riceKg;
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
  for (const r of inMill(data.adj, millId)) if (r._pending && r.item in s) s[r.item] += n(r.kg);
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
  const out = [];
  for (let k = days - 1; k >= 0; k--) {
    const day = addDays(today, -k);
    const w = windowSum(data, millIds, day, 1);
    out.push({ day, price: w.buyKg > 0 ? w.buyRp / w.buyKg : null });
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
  for (const v of onDay(live(data.gate), day)) if (ids.includes(v.mill_id)) ev.push({ id: v.id, table: 'gate_visits', millId: v.mill_id, at: v.arrived_at || v.created_at, kind: 'truck', mill: name.get(v.mill_id), plate: v.plate, who: farmers.get(v.farmer_id) || '', pending: !!v._pending });
  for (const r of onDay(live(data.buys), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'paddy_purchases', millId: r.mill_id, at: r.created_at, kind: 'buy', mill: name.get(r.mill_id), kg: n(r.net_kg), who: farmers.get(r.farmer_id) || '', pending: !!r._pending });
  for (const r of onDay(live(data.runs), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'milling_runs', millId: r.mill_id, at: r.created_at, kind: 'mill', mill: name.get(r.mill_id), kg: n(r.rice_kg), yield: (n(r.rice_kg) / n(r.paddy_kg)) * 100, pending: !!r._pending });
  for (const r of onDay(live(data.sales), day)) if (ids.includes(r.mill_id)) ev.push({ id: r.id, table: 'sales', millId: r.mill_id, at: r.created_at, kind: 'sell', mill: name.get(r.mill_id), kg: n(r.kg), item: r.item || 'rice', who: buyers.get(r.buyer_id) || '', pending: !!r._pending });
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
  payFarmer: ['owner', 'manager'],
  payBuyer: ['owner', 'manager', 'accountant'],
  history: ['owner', 'manager', 'clerk', 'operator', 'accountant', 'viewer'],
};
/** The roles a person holds for a mill, from their membership rows. */
export function rolesFor(memberships, email, orgId, millId) {
  return live(memberships).filter((m) => m.org_id === orgId && m.email === email && (m.mill_id == null || m.mill_id === millId)).map((m) => m.role);
}
export const can = (roles, what) => roles.some((r) => CAN[what].includes(r));

// ------------------------------------------------------------ money owed and history

/**
 * Who is still owed money and who still owes it, oldest first.
 * farmers: purchases not yet paid to the farmer. buyers: sales the buyer has not paid yet.
 */
export function owed(data, millIds, now = Date.now()) {
  const today = dayKey(now);
  const pick = (all, pending) => {
    const seen = new Set();
    const rows = [];
    for (const r of [...(all || []), ...(pending || []).filter((x) => x._pending)]) {
      if (seen.has(r.id) || r.deleted_at || r.paid || !millIds.includes(r.mill_id)) continue;
      seen.add(r.id);
      rows.push({ ...r, days: Math.max(0, daysBetween(dk(r), today)) });
    }
    rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const total = rows.reduce((a, r) => a + n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))), 0);
    return { rows, total };
  };
  return { farmers: pick(data.owedBuys, data.buys), buyers: pick(data.owedSales, data.sales) };
}

/** First and last day of a period: 'week' (7 days), 'month' (this month), 'lastMonth', '30' or '90' days. */
export function periodDays(period, now = Date.now()) {
  const today = dayKey(now);
  const [y, m] = today.split('-').map(Number);
  const pad = (x) => String(x).padStart(2, '0');
  if (period === 'month') return { from: `${y}-${pad(m)}-01`, to: today };
  if (period === 'lastMonth') {
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return { from: `${py}-${pad(pm)}-01`, to: addDays(`${y}-${pad(m)}-01`, -1) };
  }
  const k = period === 'week' ? 7 : period === '90' ? 90 : 30;
  return { from: addDays(today, -(k - 1)), to: today };
}

/** Records of one kind in a period, newest first, with names filled in. kind: 'buys', 'runs' or 'sales'. */
export function historyRows(data, kind, millIds, from, to) {
  const farmers = new Map(live(data.farmers).map((f) => [f.id, f.name]));
  const buyers = new Map(live(data.buyers).map((b) => [b.id, b.name]));
  const mills = new Map((data.mills || []).map((m) => [m.id, m.name]));
  return inWindow(live(data[kind]).filter((r) => millIds.includes(r.mill_id)), from, to)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((r) => ({
      ...r,
      day: dk(r),
      mill: mills.get(r.mill_id) || '',
      who: kind === 'sales' ? buyers.get(r.buyer_id) || '' : farmers.get(r.farmer_id) || '',
      total: kind === 'runs' ? null : n(r.total_rp ?? Math.round(n(r.net_kg ?? r.kg) * n(r.price_per_kg))),
      yield: kind === 'runs' ? (n(r.rice_kg) / n(r.paddy_kg)) * 100 : null,
    }));
}

/** Totals of a list of history rows. */
export function historyTotals(rows, kind) {
  const kg = rows.reduce((a, r) => a + n(kind === 'buys' ? r.net_kg : kind === 'runs' ? r.rice_kg : r.kg), 0);
  const paddy = kind === 'runs' ? rows.reduce((a, r) => a + n(r.paddy_kg), 0) : 0;
  return {
    count: rows.length,
    kg,
    rp: kind === 'runs' ? null : rows.reduce((a, r) => a + n(r.total), 0),
    yield: kind === 'runs' && paddy > 0 ? (kg / paddy) * 100 : null,
  };
}
