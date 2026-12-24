// The screens. One file for phone and web: under 1000px wide it is the phone design,
// wider it is the web design. All sums come from model.js.
import { T } from './i18n.js';
import * as M from './model.js';
import * as db from './db.js';
import { makeDemo } from './demo.js';
import { makeXlsx, makeWorkbook } from './xlsx.js';
import { receiptText, waLink } from './receipt.js';
import { reportText, escposBytes } from './report.js';
import { canPrint, printBytes } from './printer.js';
import { uuid } from './sync.js';

const $ = (id) => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (p, c = 'ico') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  home: svg('<path d="M4 11 12 4.5 20 11v8.5H4z"/><path d="M10 19.5v-5h4v5"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M8.5 12h7M12 8.5v7"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  bell: svg('<path d="M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14zM10 20.5h4"/>'),
  more: svg('<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  chev: svg('<path d="M9 6l6 6-6 6"/>', 'ico chev'),
  mill: svg('<path d="M4 20V9l5 3V9l5 3V6h6v14z"/><path d="M8 16h2M13 16h2"/>'),
  grid: svg('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'),
  scale: svg('<path d="M3 19h18M5.5 19l1.8-8h9.4l1.8 8M9 11V7h6v4"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/>'),
  truck: svg('<path d="M2.5 6.5h11v9h-11zM13.5 10h4l3.5 3.5v2h-7.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
  sack: svg('<path d="M8.5 4h7l-1 3c2.8 1.8 4 4.6 4 7.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 5.5 14.5C5.5 11.6 6.7 8.8 9.5 7z"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  ok: svg('<path d="M5 12l5 5 9-10"/>'),
  book: svg('<path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z"/><path d="M5 17.5a2 2 0 0 1 2-2h11.5M9 8.5h6"/>'),
  doc: svg('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M10 12h5M10 15.5h5"/>'),
  printer: svg('<path d="M7 9V4.5h10V9"/><path d="M5 9h14v7h-3M8 16H5V9"/><path d="M8 13.5h8v6H8z"/>'),
  wallet: svg('<path d="M4 7.5h14.5v11H4z"/><path d="M4 7.5 15 4.5v3"/><circle cx="15" cy="13" r="1.2"/>'),
  list: svg('<path d="M8 6.5h11M8 12h11M8 17.5h11"/><circle cx="4.5" cy="6.5" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17.5" r=".9"/>'),
  shield: svg('<path d="M12 3.5 19 6v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  camera: svg('<path d="M4 8h3.2l1.6-2.5h6.4L16.8 8H20v11H4z"/><circle cx="12" cy="13.3" r="3.4"/>'),
  wa: svg('<path d="M5 19.5l1.1-3.6A7.5 7.5 0 1 1 9 18.6z"/><path d="M9.5 8.8c0 3 2.6 5.7 5.7 5.7l.9-1.5-1.8-.9-.8.8a4.3 4.3 0 0 1-2.4-2.4l.8-.8-.9-1.8z"/>'),
};

// ------------------------------------------------------------ state

const S = {
  lang: db.store.get('giling:lang', 'id'),
  session: null,
  email: '',
  orgs: [],
  mine: [],
  orgId: db.store.get('giling:org', null),
  raw: null, // server data as loaded
  data: null, // raw + outbox
  pv: 'home', wv: 'overview', mill: null,
  calc: null, cmp: 'yield',
  dismissed: new Set(db.store.get('giling:dismissed', [])),
  authMode: 'in', busy: false, online: navigator.onLine,
  hist: { kind: 'buys', period: 'week', mill: 'all' }, back: 'home',
  repayFor: null, // farmer whose cash repayment is being typed
  book: '', // which part of the books screen: exp, adv or ord
  watch: '', // which part of the oversight screen: ok, cash, sig or log
  logWho: '', // the person picked in the change list ('' = everyone)
  needCode: false, // signed in with a password, the 2-step code is still to come
  mfa: null, // { on: factor | null, enroll: { id, qr, secret } | null } once read
};
let mode = 'phone';
const t = (k) => T[S.lang][k] ?? T.id[k] ?? k;
const isId = () => S.lang === 'id';
const L = () => (isId() ? 'id-ID' : 'en-US');
const NF = new Map(); // number formats are slow to make, so each is made once
const fmt = (v, d = 0) => {
  const k = L() + d;
  let f = NF.get(k);
  if (!f) NF.set(k, (f = new Intl.NumberFormat(L(), { minimumFractionDigits: d, maximumFractionDigits: d })));
  const x = Number(v || 0);
  return f.format(Object.is(x, -0) || Math.abs(x) < 0.5 * 10 ** -d ? 0 : x);
};
const rp = (v) => (v == null ? '–' : (v < 0 ? '−' : '') + 'Rp' + fmt(Math.abs(Math.round(v))));
const jt = (v) => (v == null ? '–' : Math.round(v) === 0 ? 'Rp0' : (v < 0 ? '−' : '') + 'Rp' + fmt(Math.abs(v) / 1e6, 1) + (isId() ? ' jt' : 'M'));
const sg = (v) => (v == null ? '–' : (v >= 0 ? '+' : '−') + 'Rp' + fmt(Math.abs(Math.round(v))));
const tn = (kg, d = 1) => fmt(kg / 1000, d) + ' t';
const kgs = (kg) => (Math.abs(kg) >= 1000 ? tn(kg) : fmt(kg) + ' kg');
const pct = (v, d = 1) => (v == null ? '–' : fmt(v, d) + '%');
const F = { rp, jt, kg: kgs, pct };
const dateLong = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString(L(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const dateShort = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString(L(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dateYear = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString(L(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthName = (m, y) => new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(L(), { month: 'long', timeZone: 'UTC' });
const later = (f) => requestAnimationFrame(() => requestAnimationFrame(f));

function toast(m) {
  const e = $('toast');
  e.textContent = m;
  e.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => e.classList.remove('on'), 2800);
}
function errMsg(e) {
  if (db.isNetErr(e)) return t('needSignal');
  // The database explains its own refusals in Indonesian; its built-in ones are in English.
  if (e?.code === '42501') return isId() && e.message && !/permission denied|row-level security/i.test(e.message) ? e.message : t('noPermission');
  if (e?.hint === 'no_new_company') return t('noNewOrg');
  if (e?.hint === 'needs_ok') return t('needsOkErr');
  if (e?.hint === 'need_photo') return t('photoNeed');
  if (e?.hint === 'no_photo') return t('photoNotYet');
  if (e?.code === 'P0001') return e.message;
  if (e?.code === '23505') return t('dupErr');
  if (e?.code === '23514' || e?.code === '22P02' || e?.code === '23502') return t('badValue');
  if (e?.code === '23503') return t('linkErr');
  return e?.message || String(e);
}

// rolling digits, from the design
function roll(el, str) {
  if (!el) return;
  str = String(str);
  if (RM) { el.textContent = str; return; }
  const ch = [...str], sig = ch.map((c) => (/\d/.test(c) ? 'd' : c)).join('');
  if (el._sig !== sig) {
    el._sig = sig;
    el.classList.add('rl');
    el.setAttribute('aria-label', str);
    el.innerHTML = ch.map((c) => (/\d/.test(c) ? '<span class="rd" aria-hidden="true"><span>' + '0123456789'.split('').map((d) => '<i>' + d + '</i>').join('') + '</span></span>' : '<span class="rc" aria-hidden="true"></span>')).join('');
    const kids = [...el.children];
    ch.forEach((c, k) => { if (!/\d/.test(c)) kids[k].textContent = c; });
    later(() => roll(el, str));
    return;
  }
  el.setAttribute('aria-label', str);
  const kids = [...el.children];
  ch.forEach((c, k) => { if (/\d/.test(c)) kids[k].firstChild.style.transform = `translateY(${-c * 10}%)`; else kids[k].textContent = c; });
}
function anim(root) {
  later(() => {
    root.querySelectorAll('[data-w]').forEach((e) => (e.style.width = e.dataset.w + '%'));
    root.querySelectorAll('[data-s]').forEach((e) => (e.style.transform = 'scaleY(1)'));
    root.querySelectorAll('[data-dash]').forEach((e) => (e.style.strokeDashoffset = e.dataset.dash));
    root.querySelectorAll('[data-h]').forEach((e) => (e.style.height = e.dataset.h + '%'));
    root.querySelectorAll('[data-left]').forEach((e) => (e.style.left = e.dataset.left + '%'));
  });
}

// ------------------------------------------------------------ derived view of the data

let V = null; // everything the screens show, worked out once per render
let Vkey = null;
function derive() {
  // Worked out again only when the records, the person, the dismissed alerts or the minute change.
  const key = [S.data, S.mine, S.orgId, S.dismissed.size, Math.floor(Date.now() / 60000), db.store.get('giling:gatedone', []).length];
  if (V && Vkey && key.every((x, i) => x === Vkey[i])) { fixPicks(); return; }
  Vkey = key;
  const d = S.data, now = Date.now();
  const roles = (millId) => M.rolesFor(S.mine, S.email, S.orgId, millId);
  const mills = (d?.mills || []);
  const snaps = mills.map((m) => M.millSnapshot(d, m, now));
  const anyRoles = [...new Set(mills.flatMap((m) => roles(m.id)).concat(M.rolesFor(S.mine, S.email, S.orgId, null)))];
  const tax = d?.tax ? M.taxMonth(d.tax, now, d.turnover, (d.sales || []).filter((r) => r._pending)) : null;
  const all = M.alerts(d, snaps, M.can(anyRoles, 'money') ? tax : null, now);
  const alerts = all.filter((a) => !S.dismissed.has(a.id) && (a.kind !== 'loss' || M.can(anyRoles, 'money')));
  const millIds = mills.map((m) => m.id);
  const snapOf = (id) => snaps.find((s) => s.id === id);
  const status = (s) => (alerts.some((a) => a.mill === s.id && a.level === 'bad') ? 'alert' : s.running ? 'run' : 'pause');
  V = {
    now, day: M.dayKey(now), mills, snaps, roles, anyRoles, tax, alerts, millIds, snapOf, status,
    money: M.can(anyRoles, 'money'),
    canSee: (w) => M.can(anyRoles, w),
    week: M.profitDays(d, mills, now, 7),
    cal: M.profitDays(d, mills, now, 56),
    prices: M.paddyPriceDays(d, millIds, now, 30),
    farmers: M.farmerRanking(d, millIds, now),
    gate: M.gateQueue(d, millIds, now).filter((v) => !db.store.get('giling:gatedone', []).includes(v.id)),
    tl: M.timeline(d, mills, now),
    owed: M.can(anyRoles, 'money') ? M.owed(d, millIds, now) : null,
    advLeft: M.advanceLeft(d || {}),
    orders: M.orderRows(d || {}, millIds, now),
    exp: M.expenseSummary(d || {}, millIds, M.dayKey(now), 30),
    books: [['exp', 'expensesSee'], ['adv', 'advancesSee'], ['ord', 'ordersSee']].filter(([, w]) => M.can(anyRoles, w)).map(([k]) => k),
    limit: S.orgs.find((o) => o.id === S.orgId)?.approve_over_rp || null,
    owner: M.can(M.rolesFor(S.mine, S.email, S.orgId, null), 'approve'),
    names: M.peopleNames(d || {}),
  };
  V.permits = M.can(anyRoles, 'permitsSee') ? M.permitRows(d || {}, millIds, now) : [];
  V.legal = M.can(anyRoles, 'permitsSee') || !!(tax && V.money);
  V.watch = [['ok', V.limit || V.owner ? 'money' : 'approve'], ['cash', 'cashCount'], ['sig', 'signals'], ['log', 'activity']].filter(([, w]) => M.can(anyRoles, w)).map(([k]) => k);
  V.ok = V.money || V.owner ? M.approvals(d || {}, millIds, V.limit) : { adv: [], exp: [], pay: [], count: 0 };
  V.sig = M.can(anyRoles, 'signals') ? M.signals(d || {}, mills, now) : [];
  V.cash = M.can(anyRoles, 'cashCount') ? M.cashRows(d || {}, millIds) : [];
  // The worst warning signs and what waits for the owner also show in the alerts list.
  if (V.owner && V.ok.count) V.alerts.unshift({ id: `ok:${V.ok.count}:${V.ok.adv.concat(V.ok.exp, V.ok.pay).map((r) => r.id.slice(0, 4)).join('')}`, mill: null, level: 'warn', kind: 'okWait', count: V.ok.count, go: 'ok' });
  for (const g of V.sig) if (g.level === 'bad' && !S.dismissed.has(g.id)) V.alerts.unshift({ ...g, sig: true, millName: snapOf(g.mill)?.name || '', go: 'sig' });
  for (const a of V.alerts) if (a.sig) Object.assign(a, sigNames(a));
  for (const a of V.alerts) if (a.kind === 'orderDue') { a.buyerName = d.buyers?.find((b) => b.id === a.buyerId)?.name || ''; a.itemName = t('items')[a.item] || a.item; }
  fixPicks(true);
}
function fixPicks(fresh = false) {
  if (!S.mill || !V.snapOf(S.mill)) S.mill = V.mills[0]?.id || null;
  // The calculator starts from today's real numbers, except while someone is sliding it.
  const onCalc = (mode === 'phone' ? S.pv : S.wv) === 'margin';
  if (!S.calc || !V.snapOf(S.calc.m) || (fresh && !onCalc)) setCalc(S.calc && V.snapOf(S.calc.m) ? S.calc.m : S.mill);
}
function setCalc(millId) {
  const s = V.snapOf(millId);
  if (!s) { S.calc = null; return; }
  const tm = s.terms;
  S.calc = {
    m: s.id,
    paddy: Math.round(tm.paddy ?? s.mill.hpp_per_kg ?? 7500),
    yield: +(tm.yield ?? 62).toFixed(1),
    sell: Math.round(tm.sell ?? (s.mill.het_per_kg ?? 13500) - 600),
    proc: tm.proc, byp: tm.byp,
  };
}

// ------------------------------------------------------------ shared pieces

const stName = (st) => t(st);
const stCls = (st) => (st === 'run' ? 'pos live' : st === 'alert' ? 'neg live' : '');
const state = (st) => `<span class="${stCls(st)}" style="display:inline-flex;align-items:center;gap:6px"><span class="dot"></span>${stName(st)}</span>`;
const live = (rows) => (rows || []).filter((r) => !r.deleted_at);
const pend = (r) => (r._pending ? ` <span class="pend">· ${t('pending')}</span>` : '');
const fill = (s) => Math.min(100, (s.stock.paddy + s.stock.rice) / Math.max(1, s.cap * 1000 * 4) * 100);

function siloSvg(s) {
  const h = Math.round(Math.max(0, fill(s)) / 100 * 38);
  return `<svg class="silo" viewBox="0 0 40 52" aria-hidden="true"><rect x="7" y="${48 - h}" width="26" height="${h}" style="transform:scaleY(0)" data-s/><path d="M6 14 20 4l14 10v34H6z"/><path d="M6 14h28"/></svg>`;
}
function flowSvg(s) {
  const st = [[t('intake'), tn(s.paddyInKg)], [t('paddyStore'), tn(s.stock.paddy)], [t('huller'), tn(s.riceKg)], [t('store'), tn(s.stock.rice)], [t('ship'), tn(s.shippedKg)]];
  const X = [30, 110, 190, 270, 350];
  const on = s.running && !RM;
  const ic = [
    '<g class="ln"><path d="M12 30h22v-14H12zM34 20h8l6 6v4H34"/><circle cx="18" cy="33" r="3"/><circle cx="42" cy="33" r="3"/></g>',
    '<g class="ln"><path d="M16 14 30 6l14 8v30H16z"/><path d="M16 14h28"/></g>',
    `<g class="ln"><path d="M14 10h32l-6 10H20z"/><circle class="${on ? 'spin' : ''}" cx="25" cy="30" r="7"/><circle class="${on ? 'spin r' : ''}" cx="35" cy="30" r="7"/><path d="M25 23v14M35 23v14"/></g>`,
    '<g class="ln"><path d="M16 14 30 6l14 8v30H16z"/><path d="M16 14h28"/></g>',
    '<g class="ln"><path d="M24 12h12l-2 4c5 3 7 8 7 13a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8c0-5 2-10 7-13z"/></g>',
  ];
  return `<svg class="flowsvg" viewBox="0 0 380 120" role="img" aria-label="${esc(s.name)}"><path d="M30 66 H350" class="ln" stroke-dasharray="1 5"/>
${on ? [0, 1, 2, 3, 4].map((k) => `<circle r="2.5" fill="var(--grain)"><animateMotion dur="4s" begin="${-k * 0.8}s" repeatCount="indefinite" path="M30 66 H350"/></circle>`).join('') : ''}
${X.map((x, i) => `<g transform="translate(${x - 30},4)">${ic[i]}</g><circle cx="${x}" cy="66" r="3.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.3"/><text class="tx" x="${x}" y="90" text-anchor="middle">${st[i][0]}</text><text class="vx" x="${x}" y="110" text-anchor="middle">${st[i][1]}</text>`).join('')}</svg>`;
}
const STOCK_ITEMS = ['paddy', 'rice', 'broken', 'bran', 'husk'];
function stockBlock(stock) {
  const c = ['var(--grain)', 'var(--ink)', 'var(--ink2)', '#b98a4e', 'var(--ink3)'];
  const v = STOCK_ITEMS.map((k) => Math.max(0, stock[k]));
  const tot = v.reduce((a, b) => a + b, 0);
  return `<div class="stack">${tot ? v.map((x, i) => `<i style="flex:${x};background:${c[i]};animation-delay:${i * 0.08}s"></i>`).join('') : ''}</div>
<div class="legend">${STOCK_ITEMS.map((k, i) => `<span><span class="dot" style="background:${c[i]}"></span>${t('items')[k]}<b class="${stock[k] < -0.05 ? 'neg' : ''}">${tn(stock[k], 1)}</b></span>`).join('')}</div>`;
}
function buysBlock(s) {
  const farmers = new Map(S.data.farmers.map((f) => [f.id, f.name]));
  const canHide = M.can(V.roles(s.id), 'hide');
  if (!s.buysToday.length) return `<p class="lab" style="padding:14px 0">${t('buysNone')}</p>`;
  return s.buysToday.map((b) => `<div class="row"><div class="main"><div class="t">${esc(farmers.get(b.farmer_id) || '–')}</div><div class="s">${M.clock(b.created_at)} · ${fmt(b.net_kg)} kg · ${pct(b.moisture_pct)}${pend(b)}</div></div><div class="r">${rp(b.price_per_kg)}<small>${t('perkg')}</small></div>${canHide && !b._pending ? `<button class="hide" data-hide="paddy_purchases:${b.id}" aria-label="${t('hide')}">${I.x}</button>` : ''}</div>`).join('');
}

const SL = () => {
  const m = V.snapOf(S.calc.m)?.mill || {};
  return [
    ['paddy', t('paddy'), 5000, 10000, 25, rp, isId() ? `HPP pemerintah ${rp(m.hpp_per_kg)}` : `Government HPP ${rp(m.hpp_per_kg)}`],
    ['yield', t('yield'), 50, 70, 0.1, (v) => fmt(v, 1) + '%', isId() ? 'Kg beras dari 100 kg gabah' : 'Kilos of rice from 100 kg of paddy'],
    ['sell', t('sell'), 9000, 16000, 50, rp, isId() ? `HET beras ${rp(m.het_per_kg)}` : `Rice retail cap ${rp(m.het_per_kg)}`],
    ['proc', t('proc'), 0, 1500, 10, rp, isId() ? 'Listrik, solar, upah, karung per kg beras' : 'Power, diesel, wages and sacks per kg of rice'],
    ['byp', t('byp'), 0, 1500, 10, rp, isId() ? 'Dedak, sekam dan menir, per kg beras' : 'Bran, husk and broken rice, per kg of rice'],
  ];
};
const clampP = (v, lo, hi) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
function sliders(pre) {
  const c = S.calc;
  return SL().map((s) => `<div class="slider"><label for="${pre}-s-${s[0]}">${s[1]}<b id="${pre}-o-${s[0]}">${s[5](c[s[0]])}</b></label><input type="range" id="${pre}-s-${s[0]}" data-k="${s[0]}" min="${s[2]}" max="${s[3]}" step="${s[4]}" value="${c[s[0]]}" style="--p:${clampP(c[s[0]], s[2], s[3])}%"><div class="h">${s[6]}</div></div>`).join('');
}
function calcOut() {
  const c = S.calc, g = M.margin(c), b = M.breakEven(c), s = V.snapOf(c.m), month = g * s.cap * 1000 * 26;
  const v = M.verdict(g), cls = v === 'buy' ? 'pos' : v === 'wait' ? 'neg' : 'wrn';
  const p = isId()
    ? (g >= 0 ? `Beli selama gabah di bawah ${rp(b)}.` : `Rugi ${rp(-g)} tiap kg. Tunggu gabah turun ke ${rp(b)}, atau naikkan harga jual.`)
    : (g >= 0 ? `Keep buying while paddy stays below ${rp(b)}.` : `You lose ${rp(-g)} on every kilo. Wait for paddy to drop to ${rp(b)}, or raise your selling price.`);
  return { g, b, s, month, v: t(v), cls, p };
}
function updCalc(pre) {
  const o = calcOut();
  SL().forEach((s) => {
    const i = $(pre + '-s-' + s[0]);
    if (!i) return;
    i.style.setProperty('--p', clampP(S.calc[s[0]], s[2], s[3]) + '%');
    $(pre + '-o-' + s[0]).textContent = s[5](S.calc[s[0]]);
  });
  const v = $(pre + '-v');
  if (!v) return;
  if (v.textContent !== o.v) { v.textContent = o.v; v.classList.remove('reveal'); void v.offsetWidth; v.classList.add('reveal'); }
  v.className = 'verdict big reveal ' + o.cls;
  $(pre + '-g').textContent = sg(o.g) + ' / kg';
  $(pre + '-g').className = 'g ' + o.cls;
  $(pre + '-p').textContent = o.p;
  $(pre + '-be').textContent = rp(o.b);
  $(pre + '-mo').textContent = jt(o.month);
  $(pre + '-mo').className = o.month >= 0 ? 'pos' : 'neg';
}
function alertText(a) { return a.sig ? t('sig')[a.kind](a, F) : t('al')[a.kind](a, F); }
function alertRows() {
  if (!V.alerts.length) return `<p class="lab" style="padding:28px 0">${t('allDone')}</p>`;
  return V.alerts.map((a, k) => {
    const [h, p] = alertText(a);
    return `<div class="row reveal" style="animation-delay:${k * 0.06}s;align-items:flex-start"><span class="dot ${a.level === 'bad' ? 'neg' : 'wrn'}" style="margin-top:9px;color:var(--${a.level})"></span><div class="main"><div class="t">${esc(h)}</div><div class="s" style="display:block">${esc(p)}</div><div class="acts" style="display:flex;gap:18px;margin-top:8px">${a.go && (a.go === 'legal' ? V.legal : V.watch.length) ? `<button class="swap" style="color:var(--ink)" data-watchgo="${a.go}">${t('see')}</button>` : a.mill ? `<button class="swap" style="color:var(--ink)" data-mill="${a.mill}">${t('see')}</button>` : ''}<button class="swap" data-done="${esc(a.id)}">${t('done')}</button></div></div></div>`;
  }).join('');
}
function cmpRows() {
  const S2 = V.snaps;
  const v = { yield: S2.map((s) => [s.name, s.terms.yield, pct(s.terms.yield)]), cost: S2.map((s) => [s.name, s.cost, rp(s.cost)]), riceToday: S2.map((s) => [s.name, s.riceKg, tn(s.riceKg)]) }[S.cmp];
  const vals = v.map((x) => x[1]).filter((x) => x != null);
  const mx = Math.max(...vals, 0), lo = S.cmp === 'riceToday' ? 0 : Math.min(...vals) * (S.cmp === 'cost' ? 0.93 : 0.96);
  const bi = S.cmp === 'cost' ? v.reduce((b, x, i) => (x[1] != null && (b < 0 || x[1] < v[b][1]) ? i : b), -1) : v.reduce((b, x, i) => (x[1] != null && (b < 0 || x[1] > v[b][1]) ? i : b), -1);
  return `<div class="seg" role="group">${['yield', 'cost', 'riceToday'].map((k) => `<button data-cmp="${k}" aria-pressed="${S.cmp === k}">${t(k)}</button>`).join('')}</div><div class="bars">${v.map((x, i) => `<div class="b"><span>${esc(x[0])}</span><div class="ruler"><span class="base"></span><span class="fill ${i === bi ? 'a' : ''}" data-w="${x[1] && mx > lo ? Math.max(2, ((x[1] - lo) / (mx - lo)) * 100) : 0}"></span></div><b>${x[2]}</b></div>`).join('')}</div>`;
}
const DAYW = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString(L(), { weekday: 'short', timeZone: 'UTC' });
let wkSel = 6;
function weekBlock(pre) {
  const v = V.week.map((x) => x.value ?? 0), mx = Math.max(0, ...v), mn = Math.min(0, ...v), tot = v.reduce((a, b) => a + b, 0);
  const sel = V.week[wkSel];
  return `<div class="wkv"><span id="${pre}-wl">${DAYW(sel.day)}</span><b id="${pre}-wv" class="${(sel.value ?? 0) >= 0 ? '' : 'neg'}">${sel.value == null ? '–' : jt(sel.value)}</b></div>
<div class="week" role="group">${V.week.map((x, i) => `<button class="wk ${i === 6 ? 'today' : ''}" data-wk="${i}" data-pre="${pre}" aria-pressed="${i === wkSel}" aria-label="${DAYW(x.day)}"><span class="pa"><i data-h="${v[i] > 0 && mx ? (v[i] / mx) * 100 : 0}"></i></span><span class="na"><i data-h="${v[i] < 0 && mn ? (v[i] / mn) * 100 : 0}"></i></span><small>${DAYW(x.day)}</small></button>`).join('')}</div>
<p class="lab" style="margin-top:12px">${t('weekTot')(jt(tot))}</p>`;
}
function wkPick(b) {
  const pre = b.dataset.pre, i = +b.dataset.wk, x = V.week[i];
  wkSel = i;
  document.querySelectorAll(`[data-pre="${pre}"]`).forEach((y) => y.setAttribute('aria-pressed', y === b));
  $(pre + '-wl').textContent = DAYW(x.day);
  const e = $(pre + '-wv');
  e.classList.toggle('neg', (x.value ?? 0) < 0);
  roll(e, x.value == null ? '–' : jt(x.value));
}
function marquee() {
  const it = [];
  for (const s of V.snaps) {
    if (s.terms.paddy != null) it.push([`${t('items').paddy} ${s.name}`, s.terms.paddy]);
    if (V.money && s.terms.sell != null) it.push([`${t('items').rice} ${s.name}`, s.terms.sell]);
  }
  const m0 = V.mills[0];
  if (m0) it.push(['HPP', m0.hpp_per_kg], ['HET', m0.het_per_kg]);
  const one = it.map((x) => `<span>${esc(x[0])} <b>${rp(x[1])}</b></span>`).join('');
  return `<div class="mq" aria-label="${isId() ? 'Harga 30 hari terakhir' : 'Prices, last 30 days'}"><div class="mqi">${one}${one}</div></div>`;
}
function timelineBlock() {
  if (!V.tl.length) return `<p class="lab" style="padding:14px 0">${t('tlNone')}</p>`;
  const items = t('items');
  const canHide = (e) => !e.pending && e.kind !== 'truck' && M.can(V.roles(e.millId), 'hide');
  return `<div class="tl">${V.tl.slice(-8).map((e, i) => `<div class="reveal" style="animation-delay:${i * 0.06}s"><time>${M.clock(e.at)}</time><p class="tlp"><span>${esc(t('ev')[e.kind](e, F, items))}${e.pending ? ` <span class="pend">· ${t('pending')}</span>` : ''}</span>${canHide(e) ? `<button class="hide" data-hide="${e.table}:${e.id}" aria-label="${t('hideRow')}">${I.x}</button>` : ''}</p><small>${esc(e.mill)}</small></div>`).join('')}</div>`;
}
function qualityBlock(s) {
  const q = s.quality;
  if (!q) return `<p class="lab" style="padding:14px 0">${t('qNone')}</p>`;
  const Q = [[t('qHead'), q.head_rice_pct, '', t('qTarget'), q.head_rice_pct != null && q.head_rice_pct < 80], [t('qBroken'), q.broken_pct, 'w', t('qLimit'), q.broken_pct != null && q.broken_pct > 20]].filter((x) => x[1] != null);
  return Q.map((x) => `<div class="mach"><div class="top"><span>${x[0]}</span><b style="font-weight:500" class="${x[4] ? 'neg' : ''}">${pct(x[1])}</b></div><div class="ruler" style="height:12px;margin:8px 0 6px"><span class="tk"></span><span class="base"></span><span class="fill ${x[2] ? '' : 'a'}" data-w="${x[1]}"></span></div><small>${x[3]} · ${M.clock(q.created_at)}, ${dateShort(M.dayKey(q.created_at))}</small></div>`).join('');
}

const TRK = '<svg viewBox="0 0 46 28"><path d="M2 4h24v16H2zM26 9h10l7 7v4H26"/><circle cx="10" cy="23" r="3.5"/><circle cx="34" cy="23" r="3.5"/></svg>';
function gateBlock() {
  const q = V.gate, n = q.length;
  const per = V.snaps.map((s) => [s.name, q.filter((v) => v.mill_id === s.id).length]);
  return `<div class="e-hd"><span class="e-big">${n ? t('gateN')(n) : t('gateNone')}</span>${n ? `<span class="lab">${t('longest')(q[0].waitMin)}</span>` : ''}</div>
<div class="e-road" aria-hidden="true"><span class="e-gate"></span>${q.slice(0, 8).map((v, i) => `<span class="e-trk" style="--i:${i}">${TRK}</span>`).join('')}</div>
<div class="e-q">${per.map((p) => `<span>${esc(p[0])} <b style="color:var(--ink);font-weight:500">${p[1]}</b></span>`).join('')}<span>${t('gate')}</span></div>
${q.map((v) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(v.plate)}</div><div class="s">${esc(V.snapOf(v.mill_id)?.name || '')} · ${M.clock(v.arrived_at)} · ${v.waitMin} ${isId() ? 'menit' : 'min'}${pend(v)}</div></div>${!v._pending && M.can(V.roles(v.mill_id), 'buy') ? `<button class="swap" data-weigh="${v.id}">${t('aBuy')}</button><button class="gx" data-hide="gate_visits:${v.id}" aria-label="${t('hideRow')}">${I.x}</button>` : ''}</div>`).join('')}`;
}

// Drying weather from Open-Meteo (free, no account). Cached for 30 minutes.
const WX = {};
async function loadWeather(mill) {
  const key = `${mill.lat},${mill.lon}`;
  const c = WX[key];
  if (c && (c.busy || Date.now() - c.at < 30 * 60000)) return c;
  WX[key] = { busy: true, at: Date.now() };
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${Number(mill.lat)}&longitude=${Number(mill.lon)}&hourly=precipitation_probability&forecast_days=2&timezone=Asia%2FJakarta`;
    const r = await fetch(u);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    WX[key] = { at: Date.now(), time: j.hourly.time, rain: j.hourly.precipitation_probability };
  } catch {
    WX[key] = { at: Date.now() - 25 * 60000, err: true }; // try again in 5 minutes
  }
  // Only the weather part of the screen is redrawn.
  if (V) document.querySelectorAll('[data-wx]').forEach((e) => { e.innerHTML = weatherBlock(); anim(e); });
  return WX[key];
}
function weatherBlock() {
  const mill = V.mills.find((m) => m.lat != null && m.lon != null);
  if (!mill) return `<p class="lab" style="padding:14px 0">${t('wxNoLoc')}</p>`;
  const w = WX[`${mill.lat},${mill.lon}`];
  if (!w || w.busy) { if (!w) loadWeather(mill); return `<p class="lab" style="padding:14px 0">…</p>`; }
  if (w.err || !w.time) { loadWeather(mill); return `<p class="lab" style="padding:14px 0">${t('wxErr')}</p>`; }
  const nowKey = new Date(V.now).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 13).replace(' ', 'T');
  let i0 = w.time.findIndex((x) => x.slice(0, 13) >= nowKey);
  if (i0 < 0) i0 = 0;
  const R = w.rain.slice(i0, i0 + 12).map((x) => x ?? 0), H = w.time.slice(i0, i0 + 12).map((x) => x.slice(11, 13));
  const firstWet = R.findIndex((r) => r >= 50);
  const head = firstWet === 0 ? t('wxWetNow') : firstWet > 0 ? t('wxDryUntil')(H[firstWet]) : t('wxAllDry');
  return `<div class="e-hd"><span class="e-big">${head}</span><span class="lab">${esc(mill.name)}</span></div>
<div class="e-wx" role="img" aria-label="${t('wxWet')}">${R.map((r, i) => `<i class="${r < 30 && (firstWet < 0 || i < firstWet) ? 'dry' : r >= 50 ? 'wet' : ''}" style="height:${Math.max(8, r)}%;animation-delay:${i * 0.05}s" title="${H[i]}.00 ${r}%"></i>`).join('')}</div>
<div class="e-hrs">${H.map((h) => `<span>${h}</span>`).join('')}</div>
<div class="e-leg"><span><i style="background:var(--grain)"></i>${t('wxDry')}</span><span><i style="background:var(--ink)"></i>${t('wxWet')}</span></div>
<p class="e-note">${t('wxSource')}</p>`;
}
function silosNote() { return ''; }

function farmerBlock() {
  const R = V.farmers.slice(0, 5);
  if (!R.length) return `<p class="lab" style="padding:14px 0">${t('farmerNone')}</p>`;
  const lo = Math.min(...R.map((r) => r.yield)) - 2, hi = Math.max(...R.map((r) => r.yield)) + 0.5;
  return `<p class="lab" style="margin-top:8px">${t('farmerSub')}</p>${R.map((r, i) => `<div class="e-rk"><span class="p">${i + 1}</span><span>${esc(r.name)}<small class="lab" style="display:block;font-size:12.5px">${esc(r.village)}</small></span><span class="bar"><i style="width:${((r.yield - lo) / (hi - lo)) * 100}%;animation-delay:${i * 0.08}s;${i === R.length - 1 && R.length > 2 ? 'background:var(--bad)' : ''}"></i></span><b>${pct(r.yield)}</b></div>`).join('')}`;
}
function moneyBlock(s) {
  const tm = s.terms;
  if (s.margin == null) return `<p class="lab" style="padding:14px 0">${t('noData')}</p>`;
  const pc = tm.paddy / (tm.yield / 100), g = s.margin, mx = tm.sell + tm.byp;
  const L2 = t('moneyRows');
  const rows = [[L2[0], pc, 'var(--ink)', '−'], [L2[1], tm.proc, 'var(--ink3)', '−'], [L2[2], tm.byp, 'var(--grain)', '+'], [L2[3], tm.sell, 'var(--good)', '+']];
  return `<p class="lab" style="margin-top:8px">${t('perKgRice')}</p>${rows.map((f, i) => `<div class="e-mf"><span>${f[0]}</span><span class="t"><i style="width:${Math.min(100, (f[1] / mx) * 100)}%;background:${f[2]};animation-delay:${i * 0.1}s"></i></span><b>${f[3]}${rp(f[1])}</b></div>`).join('')}<div class="e-mf tot"><span style="font-weight:500">${g >= 0 ? t('profitW') : t('lossW')}</span><span></span><b class="${g >= 0 ? 'pos' : 'neg'}">${sg(g)}</b></div>`;
}
function calBlock() {
  const v = V.cal;
  const active = v.filter((x) => x.active), good = active.filter((x) => x.value > 0).length;
  const vals = active.map((x) => x.value).filter((x) => x > 0).sort((a, b) => a - b);
  const q = (p) => vals[Math.floor(p * (vals.length - 1))] ?? 0;
  const col = (x) => (!x.active || x.value == null ? 'var(--soft)' : x.value < 0 ? 'var(--bad)' : x.value < q(0.33) ? 'var(--line)' : x.value < q(0.66) ? 'var(--ink3)' : 'var(--ink)');
  return `<div class="e-hd"><span class="e-big">${t('calN')(good, v.length)}</span><span class="lab">${t('all').toLowerCase()}</span></div>
<div class="e-cal" role="img" aria-label="${t('cal')}">${v.map((x, i) => `<i class="${i === v.length - 1 ? 'td' : ''}" title="${dateShort(x.day)}: ${x.active ? jt(x.value) : t('noMill')}" style="background:${col(x)};animation-delay:${i * 0.012}s"></i>`).join('')}</div>
<div class="e-cl">${t('loss')} <i style="background:var(--bad)"></i><i style="background:var(--line)"></i><i style="background:var(--ink3)"></i><i style="background:var(--ink)"></i> ${t('bigP')}</div>`;
}
const GEAR = '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="18"/><circle cx="28" cy="28" r="6"/><path d="M28 4v8M28 44v8M4 28h8M44 28h8M11 11l6 6M39 39l6 6M45 11l-6 6M17 39l-6 6"/></svg>';
function machTiles(s) {
  if (!s.machines.length) return '';
  const can = M.can(V.roles(s.id), 'service');
  return `<div class="e-mt">${s.machines.map((m) => {
    const cls = m.state === 'due' ? 'b' : m.state === 'soon' ? 'w' : 'on';
    const txt = m.state === 'due' ? t('machDue') : m.state === 'soon' ? t('machSoon') : t('machOk');
    return `<div class="${cls}">${GEAR}<span>${esc(m.name)}</span><b class="${m.state === 'due' ? 'neg' : ''}">${t('machLast')(m.since)}</b><small class="${m.state === 'due' ? 'neg' : m.state === 'soon' ? 'wrn' : ''}">${txt} · ${t('machEvery')(m.every)}</small>${can && m.since > 0 ? `<button class="swap svc" data-svc="${m.id}">${t('serviced')}</button>` : ''}</div>`;
  }).join('')}</div>`;
}
function price30Block() {
  const P = V.prices, have = P.filter((x) => x.price != null);
  if (!have.length) return `<p class="lab" style="padding:14px 0">${t('noData')}</p>`;
  const c = S.calc, b = V.money && c ? M.breakEven(c) : null, hpp = V.mills[0]?.hpp_per_kg ?? null;
  const all = have.map((x) => x.price).concat([b, hpp].filter((x) => x != null));
  const lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.02;
  const y = (v) => 118 - ((v - lo) / (hi - lo)) * 108, X = (i) => (i / (P.length - 1)) * 270;
  const last = have[have.length - 1].price, ok = b == null ? null : last <= b;
  let d = '', pen = false;
  P.forEach((x, i) => { if (x.price == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${y(x.price).toFixed(1)} `; pen = true; });
  let li = P.length - 1;
  while (li > 0 && P[li].price == null) li--;
  return `<div class="e-hd"><span class="e-big">${rp(last)}</span>${ok == null ? '' : `<span class="lab ${ok ? 'pos' : 'neg'}">${ok ? t('belowBe') : t('aboveBe')}</span>`}</div>
<svg class="e-pc" viewBox="0 0 320 140" role="img" aria-label="${t('price30')}">${hpp ? `<line class="hp" x1="0" x2="270" y1="${y(hpp)}" y2="${y(hpp)}"/><text x="276" y="${y(hpp) + 4}">HPP</text>` : ''}${b != null ? `<line class="be" x1="0" x2="270" y1="${y(b)}" y2="${y(b)}"/><text class="g" x="276" y="${y(b) + 4}">${t('impas')}</text>` : ''}<path class="ln" d="${d.trim()}"/><circle cx="${X(li)}" cy="${y(last)}" r="4" fill="var(--grain)"/><text x="0" y="138">${dateShort(P[0].day)}</text><text x="270" y="138" text-anchor="end">${t('todayW')}</text></svg>
<p class="e-note">${t('price30Note')}</p>`;
}
function taxBlock() {
  const x = V.tax;
  if (!x) return '';
  if (!x.total && !x.plan?.final) return `<p class="lab" style="padding:14px 0">${t('taxEmpty')}</p>`;
  const col = { final: 'var(--ink)', pph25: 'var(--ink)', pph21: 'var(--ink3)', pph23: 'var(--grain)', ppn: 'var(--line)' };
  return `<div class="e-hd"><span class="e-big">${jt(x.total)}</span><span class="lab">${t('taxEst')(monthName(x.month, x.year))}</span></div>
<div class="e-tx" aria-hidden="true">${x.items.filter((i) => i.rp).map((i, k) => `<i style="width:${(i.rp / x.total) * 100}%;background:${col[i.key]};animation-delay:${k * 0.1}s"></i>`).join('')}</div>
${x.items.map((i) => `<div class="e-tr"><i style="background:${col[i.key]}"></i><span>${t(i.key)}<small>${t(i.key + 's')}</small></span><b>${i.rp ? jt(i.rp) : 'Rp0'}</b></div>`).join('')}
<div class="e-due"><div><b>${t('payBy')(dateShort(x.payBy))}</b><br><span>${t('reportBy')(dateShort(x.reportBy))}</span></div><strong>${t('daysN')(x.daysLeft)}</strong></div>
<p class="e-note">${t('taxNote')}</p>`;
}
function pendingBar() {
  const n = db.outbox().filter((x) => x.orgId === S.orgId).length;
  if (!n && S.online) return '';
  return `<div class="pbar">${!S.online ? `<span>${t('offline')}</span>` : ''}${n ? `<span>${t('pendingN')(n)}</span>${S.online ? `<button class="swap" data-flush>${t('sendNow')}</button>` : ''}` : ''}</div>`;
}


// ------------------------------------------------------------ payments, history and receipts

const company = () => S.orgs.find((o) => o.id === S.orgId)?.name || '';
const dateMid = (ts) => dateShort(M.dayKey(ts)) + ' ' + M.dayKey(ts).slice(0, 4);
function receiptLink(kind, r) {
  const who = kind === 'buy' ? S.data.farmers.find((f) => f.id === r.farmer_id) : S.data.buyers.find((b) => b.id === r.buyer_id);
  const text = receiptText(kind, r, {
    company: company(), mill: V.snapOf(r.mill_id)?.name || '', who: who?.name || '', item: t('items')[r.item || 'rice'], lang: S.lang,
    advanceLeft: kind === 'buy' && Number(r.advance_rp) > 0 ? (V.advLeft.get(r.farmer_id)?.left ?? null) : null,
    f: { rp, kgs: (v) => fmt(v, v % 1 ? 1 : 0) + ' kg', pct: (v) => pct(v), date: dateMid, clock: M.clock },
  });
  return waLink(who?.phone, text);
}
const waBtn = (kind, r, label = '') => `<a class="wa${label ? ' pill o' : ''}" href="${esc(receiptLink(kind, r))}" target="_blank" rel="noopener" aria-label="${t('sendWa')}">${I.wa}${label}</a>`;
const printBtn = (kind, r, label = '') => (canPrint() ? `<button class="wa${label ? ' pill o' : ''}" data-print="${kind}:${esc(r.id)}" aria-label="${t('printR')}">${I.printer}${label}</button>` : '');
/** The receipt text for printing: the same as the WhatsApp one. */
function receiptPlain(kind, r) {
  const who = kind === 'buy' ? S.data.farmers.find((f) => f.id === r.farmer_id) : S.data.buyers.find((b) => b.id === r.buyer_id);
  return receiptText(kind, r, {
    company: company(), mill: V.snapOf(r.mill_id)?.name || '', who: who?.name || '', item: t('items')[r.item || 'rice'], lang: S.lang,
    advanceLeft: kind === 'buy' && Number(r.advance_rp) > 0 ? (V.advLeft.get(r.farmer_id)?.left ?? null) : null,
    f: { rp, kgs: (v) => fmt(v, v % 1 ? 1 : 0) + ' kg', pct: (v) => pct(v), date: dateMid, clock: M.clock },
  });
}
let lastReceipt = null; // the record on the "saved" screen, which may not be in the lists yet
async function printReceipt(kind, id, b) {
  const all = kind === 'buy' ? [...(S.data.buys || []), ...(S.data.owedBuys || [])] : [...(S.data.sales || []), ...(S.data.owedSales || [])];
  const r = all.find((x) => x.id === id) || (lastReceipt?.[1]?.id === id ? lastReceipt[1] : null);
  if (!r) return;
  b.disabled = true;
  try { await printBytes(escposBytes(receiptPlain(kind, r))); toast(t('printed')); } catch (e) { if (e?.name !== 'NotFoundError') toast(e?.message === 'no-write' ? t('printNoWrite') : t('printFail')); } finally { b.disabled = false; }
}
function owedDuo() {
  const o = V.owed;
  return `<div class="duo owed"><div><span class="lab">${t('toFarmers')}</span><b class="${o.farmers.total ? 'neg' : ''}">${jt(o.farmers.total)}</b><small class="lab">${t('nRec')(o.farmers.rows.length)}</small></div><div><span class="lab">${t('fromBuyers')}</span><b class="${o.buyers.total ? 'wrn' : ''}">${jt(o.buyers.total)}</b><small class="lab">${t('nRec')(o.buyers.rows.length)}</small></div></div>`;
}
function owedSummary(web) {
  if (!V.owed) return '';
  const body = owedDuo();
  return web ? wsec(t('owedT'), `<button data-wv="money">${t('view')}</button>`) + body : sec(t('owedT'), `<button data-go="money">${t('view')}</button>`) + body;
}
function owedRows(list, table, kind) {
  if (!list.rows.length) return `<p class="lab" style="padding:14px 0">${t('allPaid')}</p>`;
  const names = new Map((kind === 'buy' ? S.data.farmers : S.data.buyers).map((p) => [p.id, p.name]));
  const shown = list.rows.slice(0, 150);
  return shown.map((r) => {
    const total = r.payable ?? Number(r.total_rp ?? Math.round(Number(r.net_kg ?? r.kg) * Number(r.price_per_kg)));
    const can = !r._pending && M.can(V.roles(r.mill_id), kind === 'buy' ? 'payFarmer' : 'payBuyer');
    return `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(names.get(kind === 'buy' ? r.farmer_id : r.buyer_id) || '–')}</div><div class="s">${V.snaps.length > 1 ? esc(V.snapOf(r.mill_id)?.name || '') + ' · ' : ''}<span class="nw">${dateShort(M.dayKey(r.created_at))}, <span class="${r.days > 14 ? 'neg' : ''}">${t('daysAgo')(r.days)}</span></span>${pend(r)}</div></div><div class="r">${rp(total)}<small>${kgs(Number(r.net_kg ?? r.kg))}</small></div>${kind === 'buy' ? photoBtn(r) : ''}${waBtn(kind, r)}${printBtn(kind, r)}${can ? (kind === 'buy' && !V.owner && M.needsPayOk(r, V.limit) ? `<span class="tag">${t('payNeedsOk')}</span>` : `<button class="swap" data-pay="${table}:${r.id}">${t('payBtn')}</button>`) : ''}</div>`;
  }).join('') + (list.rows.length > shown.length ? `<p class="lab" style="padding:10px 0">${t('hMore')(list.rows.length - shown.length)}</p>` : '');
}
function moneyBody(web) {
  const o = V.owed;
  if (!o) return `<p class="lab">${t('noPermission')}</p>`;
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  return `${owedDuo()}${part(t('toFarmers'), owedRows(o.farmers, 'paddy_purchases', 'buy'))}${part(t('fromBuyers'), owedRows(o.buyers, 'sales', 'sell'))}`;
}
const KINDS = () => [['buys', t('hBuys'), V.canSee('buy') || V.money], ['runs', t('hRuns'), V.canSee('stock')], ['sales', t('hSales'), V.money]].filter((k) => k[2]);
function histState() {
  const kinds = KINDS().map((k) => k[0]);
  if (!kinds.includes(S.hist.kind)) S.hist.kind = kinds[0] || 'buys';
  if (S.hist.mill !== 'all' && !V.snapOf(S.hist.mill)) S.hist.mill = 'all';
  const { from, to } = M.periodDays(S.hist.period, V.now);
  const ids = S.hist.mill === 'all' ? V.millIds : [S.hist.mill];
  const rows = M.historyRows(S.data, S.hist.kind, ids, from, to);
  return { from, to, rows, tot: M.historyTotals(rows, S.hist.kind) };
}
function historyBody() {
  const h = histState(), k = S.hist.kind, items = t('items');
  const seg = (attr, list, cur) => `<div class="seg" role="group" style="margin-top:10px;flex-wrap:wrap">${list.map(([v, l]) => `<button data-${attr}="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  const periods = [['week', t('pWeek')], ['month', t('pMonth')], ['lastMonth', t('pLastMonth')], ['30', t('p30')], ['90', t('p90')]];
  const money = (r) => M.can(V.roles(r.mill_id), 'money') || k === 'buys';
  const row = (r) => {
    if (k === 'buys') return `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(r.who || '–')}</div><div class="s">${dateShort(r.day)} ${M.clock(r.created_at)}${r.mill ? ' · ' + esc(r.mill) : ''} · ${fmt(r.net_kg)} kg · ${pct(r.moisture_pct)}${pend(r)}</div></div><div class="r">${rp(r.total)}<small class="${r.paid ? 'pos' : ''}">${rp(r.price_per_kg)}/kg · ${r.paid ? t('paidL') : t('unpaidL')}</small></div>${photoBtn(r)}${waBtn('buy', r)}${printBtn('buy', r)}</div>`;
    if (k === 'runs') return `<div class="row"><div class="main"><div class="t" style="font-size:16px">${fmt(r.rice_kg)} kg ${items.rice.toLowerCase()}</div><div class="s">${dateShort(r.day)} ${M.clock(r.created_at)}${r.mill ? ' · ' + esc(r.mill) : ''}${r.who ? ' · ' + esc(r.who) : ''} · ${fmt(r.paddy_kg)} kg ${items.paddy.toLowerCase()}${pend(r)}</div></div><div class="r">${pct(r.yield)}<small>${t('yield')}</small></div></div>`;
    return `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(r.who || '–')}</div><div class="s">${dateShort(r.day)} ${M.clock(r.created_at)}${r.mill ? ' · ' + esc(r.mill) : ''} · ${fmt(r.kg)} kg ${items[r.item || 'rice'].toLowerCase()}${pend(r)}</div></div><div class="r">${money(r) ? rp(r.total) : ''}<small class="${r.paid ? 'pos' : ''}">${rp(r.price_per_kg)}/kg · ${r.paid ? t('paidL') : t('unpaidL')}</small></div>${waBtn('sell', r)}${printBtn('sell', r)}</div>`;
  };
  const shown = h.rows.slice(0, 200);
  if (V.snaps.length < 2) shown.forEach((r) => { r.mill = ''; });
  return `${seg('hkind', KINDS().map((x) => [x[0], x[1]]), k)}${seg('hper', periods, S.hist.period)}
${V.snaps.length > 1 ? `<label class="fld" style="margin-top:14px"><span>${t('mills')}</span><select data-hmill><option value="all">${t('allMillsF')}</option>${V.snaps.map((x) => `<option value="${x.id}" ${S.hist.mill === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
<div class="htot"><div><span class="lab">${dateShort(h.from)} – ${dateShort(h.to)}</span><b>${t('recordsN')(h.tot.count)}</b></div><div><span class="lab">${k === 'runs' ? t('riceT') : t('weightL')}</span><b>${tn(h.tot.kg)}</b></div><div><span class="lab">${k === 'runs' ? t('yield') : t('total')}</span><b>${k === 'runs' ? pct(h.tot.yield) : jt(h.tot.rp)}</b></div></div>
<button class="pill k" data-xlsx style="width:100%;margin:6px 0 10px" ${h.rows.length ? '' : 'disabled'}>${t('download')}</button>
${shown.length ? shown.map(row).join('') : `<p class="lab" style="padding:14px 0">${t('hNone')}</p>`}${h.rows.length > shown.length ? `<p class="lab" style="padding:10px 0">${t('hMore')(h.rows.length - shown.length)}</p>` : ''}`;
}
function downloadXlsx() {
  const h = histState(), k = S.hist.kind;
  const no = (r) => String(r.id).replace(/-/g, '').slice(0, 8).toUpperCase();
  const st = (r) => (r.paid ? t('paidL') : t('unpaidL'));
  const num1 = (v) => (v == null ? null : Math.round(Number(v) * 10) / 10);
  const head = { buys: t('xBuys'), runs: t('xRuns'), sales: t('xSales') }[k];
  const rows = h.rows.map((r) => {
    const base = [r.day, M.clock(r.created_at), r.mill];
    if (k === 'buys') return [...base, r.who, num1(r.gross_kg), num1(r.deduction_kg), num1(r.net_kg), num1(r.moisture_pct), Number(r.price_per_kg), r.total, st(r), no(r)];
    if (k === 'runs') return [...base, r.who, num1(r.paddy_kg), num1(r.rice_kg), num1(r.yield), num1(r.broken_kg), num1(r.bran_kg), num1(r.husk_kg), num1(r.head_rice_pct), no(r)];
    return [...base, r.who, t('items')[r.item || 'rice'], num1(r.kg), Number(r.price_per_kg), r.total, st(r), no(r)];
  });
  const name = { buys: t('hBuys'), runs: t('hRuns'), sales: t('hSales') }[k];
  const bytes = makeXlsx(`${name} ${h.from} ${h.to}`, head, rows);
  saveFile(bytes, `giling-${name.toLowerCase()}-${h.from}-${h.to}.xlsx`);
}
function saveFile(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
/** The owner's backup: every record of the company, hidden ones too, one sheet per table. */
async function downloadBackup(b) {
  b.disabled = true;
  b.textContent = t('backupMaking');
  try {
    const all = await db.backupOrg(S.orgId);
    const cellv = (v) => (v == null ? null : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'object' ? JSON.stringify(v) : String(v));
    const org = all.organizations[0];
    const now = new Date();
    const sheets = [{ name: 'Info', header: [t('backupWhat'), t('backupVal')], rows: [[t('company'), org?.name || ''], [t('backupAt'), `${M.dayKey(now)} ${M.clock(now)} WIB`], ...Object.entries(all).map(([k, rows]) => [k, rows.length])] }];
    for (const [k, rows] of Object.entries(all)) {
      const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      sheets.push({ name: k, header: cols.length ? cols : ['id'], rows: rows.map((r) => cols.map((c) => cellv(r[c]))) });
    }
    const slug = String(org?.name || 'perusahaan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'perusahaan';
    saveFile(makeWorkbook(sheets), `giling-cadangan-${slug}-${M.dayKey(now)}.xlsx`);
    toast(t('backupDone'));
  } catch (e) { toast(errMsg(e)); } finally { if (document.body.contains(b)) { b.disabled = false; b.textContent = t('backupBtn'); } }
}
// ------------------------------------------------------------ expenses, advances (kasbon) and orders

const today = () => M.dayKey(Date.now());
const canAt = (what) => V.mills.filter((m) => M.can(V.roles(m.id), what));
const millSel = (mills, name = 'mill_id', opt = false) => (mills.length > 1 || opt
  ? `<label class="fld"><span>${t('mills')}</span><select name="${name}">${opt ? `<option value="">${t('anyMill')}</option>` : ''}${mills.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>`
  : `<input type="hidden" name="${name}" value="${mills[0]?.id || ''}">`);
const fieldB = (name, label, extra = '', type = 'text', value = '') => `<label class="fld"><span>${label}</span><input name="${name}" type="${type}" value="${esc(value)}" ${type === 'number' ? 'inputmode="numeric" step="1"' : ''} ${extra}></label>`;
const del = (table, r) => (!r._pending && M.can(V.roles(r.mill_id || null), 'hide') ? `<button class="gx" data-hide="${table}:${r.id}" aria-label="${t('hideRow')}">${I.x}</button>` : '');
const millName = (id) => (V.snaps.length > 1 && id ? esc(V.snapOf(id)?.name || '') + ' · ' : '');

function expBody(web) {
  const x = V.exp, part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const addAt = canAt('expensesAdd');
  const real = V.snaps.filter((sn) => sn.terms.procReal);
  const kinds = M.EXPENSE_KINDS.filter((k) => x.byKind[k] > 0);
  const top = `<div class="duo owed"><div><span class="lab">${t('exp30')}</span><b>${jt(x.total)}</b><small class="lab">${t('nRec')(x.rows.length)}</small></div><div><span class="lab">${t('expPerKg')}</span><b>${x.perKg == null ? '–' : rp(x.perKg)}</b><small class="lab">${t('expPerKgS')}</small></div></div>
<p class="lab" style="margin:10px 0 0">${real.length ? t('expRealOn') : t('expRealOff')}</p>
${kinds.length ? `<div class="bars" style="margin-top:14px">${kinds.map((k) => `<div class="b"><span>${t('expKinds')[k]}</span><div class="ruler"><span class="base"></span><span class="fill" data-w="${(x.byKind[k] / Math.max(...kinds.map((q) => x.byKind[q]))) * 100}"></span></div><b>${jt(x.byKind[k])}</b></div>`).join('')}</div>` : ''}`;
  const form = addAt.length ? part(t('expAdd'), `<form class="set" data-form="expense" style="border:0;padding-top:0">${millSel(addAt)}
<label class="fld"><span>${t('expKind')}</span><select name="kind">${M.EXPENSE_KINDS.map((k) => `<option value="${k}">${t('expKinds')[k]}</option>`).join('')}</select></label>
${fieldB('amount_rp', t('amountRp'), 'required min="1" max="100000000000"', 'number')}${fieldB('spent_on', t('dateL'), `required max="${today()}"`, 'date', today())}${fieldB('note', t('note'), 'maxlength="200"')}
<button class="pill k" type="submit">${t('save')}</button></form>`) : '';
  const list = x.rows.length ? x.rows.slice(0, 100).map((r) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${t('expKinds')[r.kind] || esc(r.kind)}</div><div class="s">${millName(r.mill_id)}${dateShort(String(r.spent_on).slice(0, 10))}${r.note ? ' · ' + esc(r.note) : ''}${pend(r)}</div></div><div class="r">${rp(Number(r.amount_rp))}</div>${del('expenses', r)}</div>`).join('') : `<p class="lab" style="padding:14px 0">${t('expNone')}</p>`;
  return top + form + part(t('exp30L'), list);
}

function advBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const can = V.canSee('advancesAdd');
  const names = new Map(S.data.farmers.map((f) => [f.id, f.name]));
  const owing = [...V.advLeft.entries()].filter(([, v]) => v.left > 0).sort((a, b) => b[1].left - a[1].left);
  const total = owing.reduce((a, [, v]) => a + v.left, 0);
  const top = `<div class="duo owed"><div><span class="lab">${t('advTotal')}</span><b class="${total ? 'wrn' : ''}">${jt(total)}</b><small class="lab">${t('advN')(owing.length)}</small></div></div>`;
  const repayForm = (fid, left) => `<form class="set" data-form="repay" data-fid="${fid}" style="border:0;padding:4px 0 14px"><label class="fld sm"><span>${t('repayQ')(rp(left))}</span><input name="amount_rp" type="number" inputmode="numeric" step="1" min="1" max="${left}" required value="${left}"></label><button class="pill k" type="submit">${t('save')}</button> <button class="swap" type="button" data-repay="">${t('cancel')}</button></form>`;
  const rows = owing.length ? owing.map(([fid, v]) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(names.get(fid) || '–')}</div><div class="s">${v.lastGiven ? t('advLast')(dateShort(v.lastGiven)) : ''}</div></div><div class="r">${rp(v.left)}</div>${can && S.repayFor !== fid ? `<button class="swap" data-repay="${fid}">${t('repayBtn')}</button>` : ''}</div>${can && S.repayFor === fid ? repayForm(fid, v.left) : ''}`).join('') : `<p class="lab" style="padding:14px 0">${t('advNone')}</p>`;
  const form = can ? part(t('advAdd'), `<form class="set" data-form="advance" style="border:0;padding-top:0"><datalist id="dl-farmers">${S.data.farmers.slice(0, 500).map((f) => `<option value="${esc(f.name)}"></option>`).join('')}</datalist>
${fieldB('farmer', t('farmer'), 'required maxlength="80" list="dl-farmers" autocomplete="off"')}${fieldB('amount_rp', t('amountRp'), 'required min="1" max="10000000000"', 'number')}
${fieldB('given_on', t('dateL'), `required max="${today()}"`, 'date', today())}${millSel(canAt('advancesAdd'), 'mill_id', true)}${fieldB('note', t('note'), 'maxlength="200"')}
<p class="lab">${t('advHint')}</p><button class="pill k" type="submit">${t('advGive')}</button></form>`) : '';
  const recent = live(S.data.advances).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 30);
  const hist = recent.length ? recent.map((r) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(names.get(r.farmer_id) || '–')}</div><div class="s">${dateShort(String(r.given_on || today()).slice(0, 10))} · ${r.kind === 'repay' ? t('advRepaid') : t('advGiven')}${r.note ? ' · ' + esc(r.note) : ''}${pend(r)}</div></div><div class="r ${r.kind === 'repay' ? 'pos' : ''}">${r.kind === 'repay' ? '−' : ''}${rp(Number(r.amount_rp))}</div>${can && !r._pending ? `<button class="gx" data-hide="advances:${r.id}" aria-label="${t('hideRow')}">${I.x}</button>` : ''}</div>`).join('') : '';
  return top + part(t('advOwing'), rows) + form + (hist ? part(t('advHist'), hist) : '');
}

function ordBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const addAt = canAt('ordersAdd');
  const names = new Map((S.data.buyers || []).map((b) => [b.id, b.name]));
  const open = V.orders.filter((o) => !o.done), done = V.orders.filter((o) => o.done).slice(0, 15);
  const row = (o) => {
    const late = !o.done && o.daysLeft != null && o.daysLeft < 0, soon = !o.done && o.daysLeft != null && o.daysLeft <= 2;
    const due = o.due_on ? `<span class="${late ? 'neg' : soon ? 'wrn' : ''}">${t('dueL')(dateShort(String(o.due_on).slice(0, 10)), o.daysLeft)}</span>` : t('noDue');
    const can = !o._pending && M.can(V.roles(o.mill_id), 'ordersAdd');
    return `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(names.get(o.buyer_id) || '–')}</div><div class="s">${millName(o.mill_id)}${t('items')[o.item]} · ${due}${o.price_per_kg ? ' · ' + rp(o.price_per_kg) + '/kg' : ''}${o.note ? ' · ' + esc(o.note) : ''}${pend(o)}</div></div><div class="r">${fmt(o.leftKg)} kg<small>${t('ofKg')(fmt(o.deliveredKg), fmt(Number(o.kg)))}</small></div>${!o.done && can ? `<button class="swap" data-closeorder="${o.id}">${t('closeOrder')}</button>` : ''}${can ? `<button class="gx" data-hide="orders:${o.id}" aria-label="${t('hideRow')}">${I.x}</button>` : ''}</div>`;
  };
  const top = `<div class="duo owed"><div><span class="lab">${t('ordOpen')}</span><b>${open.length}</b><small class="lab">${tn(open.reduce((a, o) => a + o.leftKg, 0))} ${t('ordLeft')}</small></div><div><span class="lab">${t('ordLate')}</span><b class="${open.some((o) => o.daysLeft != null && o.daysLeft < 0) ? 'neg' : ''}">${open.filter((o) => o.daysLeft != null && o.daysLeft < 0).length}</b></div></div>`;
  const form = addAt.length ? part(t('ordAdd'), `<form class="set" data-form="order" style="border:0;padding-top:0"><datalist id="dl-buyers">${(S.data.buyers || []).slice(0, 500).map((b) => `<option value="${esc(b.name)}"></option>`).join('')}</datalist>
${fieldB('buyer', t('buyer'), 'required maxlength="80" list="dl-buyers" autocomplete="off"')}${millSel(addAt)}
<label class="fld"><span>${isId() ? 'Barang' : 'Item'}</span><select name="item">${['rice', 'broken', 'bran', 'husk'].map((i) => `<option value="${i}">${t('items')[i]}</option>`).join('')}</select></label>
<div class="two">${fieldB('kg', 'kg', 'required min="1" max="2000000"', 'number')}${fieldB('price_per_kg', t('priceOpt'), 'min="1" max="100000"', 'number')}</div>
${fieldB('due_on', t('dueOn'), `min="${today()}" max="${M.addDays(today(), 730)}"`, 'date')}${fieldB('note', t('note'), 'maxlength="200"')}
<p class="lab">${t('ordHint')}</p><button class="pill k" type="submit">${t('save')}</button></form>`) : '';
  return top + part(t('ordOpenL'), open.length ? open.map(row).join('') : `<p class="lab" style="padding:14px 0">${t('ordNone')}</p>`) + form + (done.length ? part(t('ordDone'), done.map(row).join('')) : '');
}

function booksBody(web) {
  const tabs = V.books;
  if (!tabs.length) return `<p class="lab">${t('noPermission')}</p>`;
  if (!tabs.includes(S.book)) S.book = tabs[0];
  const seg = tabs.length > 1 ? `<div class="seg" role="group" style="margin:16px 0 6px">${tabs.map((k) => `<button data-book="${k}" aria-pressed="${S.book === k}">${t('bookTabs')[k]}</button>`).join('')}</div>` : '';
  return seg + (S.book === 'exp' ? expBody(web) : S.book === 'adv' ? advBody(web) : ordBody(web));
}
function pBooks() {
  $('p-books').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button></div><h1 class="ttl">${t('booksT')}</h1><p class="lab" style="font-size:16px">${t('booksS')}</p>${booksBody(false)}<div style="height:24px"></div>`;
  anim($('p-books'));
}
function wBooks() { $('wm').innerHTML = `${wBar(t('booksT'))}<div class="wh"><div><h1>${t('booksT')}</h1><p>${t('booksS')}</p></div></div><div style="max-width:860px">${booksBody(true)}</div>`; anim($('wm')); }

// The daily report: today's totals as a WhatsApp message.
let lastReport = null;
/** The daily report link. Worked out once per data copy, language and minute, though up to 3 buttons show it. */
function reportLink() {
  const key = [S.lang, V.money, Math.floor(Date.now() / 60000)].join('|');
  if (lastReport && lastReport.data === S.data && lastReport.key === key) return lastReport.link;
  const link = reportLinkNow();
  lastReport = { data: S.data, key, link };
  return link;
}
function reportLinkNow() {
  const r = M.dayReport(S.data, V.mills.filter((m) => M.can(V.roles(m.id), 'report')), Date.now());
  const text = reportText(r, { company: company(), lang: S.lang, money: V.money, f: { rp: (v) => rp(v), kgs: (v) => fmt(v, v % 1 ? 1 : 0) + ' kg', pct: (v) => pct(v), date: (d) => dateLong(d) } });
  return waLink('', text);
}
const reportBtn = () => (V.canSee('report') ? `<a class="pill o" href="${esc(reportLink())}" target="_blank" rel="noopener" data-report style="display:inline-flex;align-items:center;gap:8px">${I.wa}${t('reportBtn')}</a>` : '');

function pMoney() {
  $('p-money').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button></div><h1 class="ttl">${t('moneyT')}</h1><p class="lab" style="font-size:16px">${t('moneyS')}</p>${moneyBody(false)}<div style="height:24px"></div>`;
}
function pHistory() {
  $('p-history').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button></div><h1 class="ttl">${t('historyT')}</h1><p class="lab" style="font-size:16px">${t('historyS')}</p>${historyBody()}<div style="height:24px"></div>`;
}
function wMoney() { $('wm').innerHTML = `${wBar(t('moneyT'))}<div class="wh"><div><h1>${t('moneyT')}</h1><p>${t('moneyS')}</p></div></div><div style="max-width:860px">${moneyBody(true)}</div>`; }
function wHistory() { $('wm').innerHTML = `${wBar(t('historyT'))}<div class="wh"><div><h1>${t('historyT')}</h1><p>${t('historyS')}</p></div></div><div style="max-width:860px">${historyBody()}</div>`; }

// ------------------------------------------------------------ phone

function sec(title, extra = '') { return `<h2 class="sec">${title}${extra}</h2>`; }
function pHome() {
  const sn = V.snaps, run = sn.filter((s) => V.status(s) !== 'pause').length;
  const rice = sn.reduce((a, s) => a + s.riceKg, 0), cap = sn.reduce((a, s) => a + s.cap, 0), pin = sn.reduce((a, s) => a + s.paddyInKg, 0);
  const pr = sn.some((s) => s.profitToday == null) ? null : sn.reduce((a, s) => a + s.profitToday, 0);
  const a0 = V.alerts[0];
  const o = V.money && S.calc ? calcOut() : null;
  const pos = (v) => Math.min(97, Math.max(3, ((v - 6000) / (9500 - 6000)) * 100));
  const hpp = V.mills[0]?.hpp_per_kg;
  $('p-home').innerHTML = `<div class="ptop"><span class="d">${dateLong(V.day)}</span><div class="lang" role="group" aria-label="${t('lang')}"><button data-lang="id" aria-pressed="${isId()}">ID</button><button data-lang="en" aria-pressed="${!isId()}">EN</button></div></div>
${pendingBar()}${marquee()}<h1 class="ttl" style="margin-top:18px">${t('mills')}</h1>
<p class="lab" style="font-size:15.5px;margin-top:2px"><b id="ph-r" style="color:var(--ink);font-weight:500">0</b> t ${isId() ? 'beras hari ini dari' : 'of rice today, of'} ${fmt(cap, 0)} t</p>
<div class="car" id="car" aria-label="${t('mills')}">${sn.map((s, i) => {
    const st = V.status(s), H = s.hours, mx = Math.max(s.cap * 1000, ...H, 1);
    const d = H.map((v, k) => `${k ? 'L' : 'M'}${((k / 23) * 200).toFixed(1)} ${(52 - (v / mx) * 48).toFixed(1)}`).join(' ');
    return `<button class="mc st-${st}" data-mill="${s.id}" data-ci="${i}"><span class="ml">${esc(s.name)} · <span class="${st === 'alert' ? 'neg' : ''}">${stName(st)}</span></span><b class="mt" id="mc-${i}">0</b><span class="ml">${t('of')} ${fmt(s.cap, 0)} t${V.money && s.margin != null ? ` · <span class="${s.margin >= 0 ? 'pos' : 'neg'}">${sg(s.margin)}/kg</span>` : ''}</span><svg viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" vector-effect="non-scaling-stroke"/></svg><span class="mf"><i data-w="${Math.min(100, (s.riceKg / (s.cap * 1000)) * 100)}"></i></span></button>`;
  }).join('')}</div>
${sn.length > 1 ? `<div class="cdots" role="group" aria-label="${t('mills')}">${sn.map((s, i) => `<button data-cdot="${i}" aria-label="${esc(s.name)}" aria-pressed="${i === 0}"></button>`).join('')}</div>` : ''}
<div class="duo">${V.money ? `<div><span class="lab">${t('profit')}</span><b id="ph-p" class="${(pr ?? 0) >= 0 ? 'pos' : 'neg'}">0</b></div>` : ''}<div><span class="lab">${t('paddyIn')}</span><b id="ph-i">0</b></div></div>
${a0 ? `<button class="alert" data-go="alerts"><span class="ab"></span><p>${esc(alertText(a0)[0])}<small>${V.alerts.length > 1 ? (isId() ? `dan ${V.alerts.length - 1} hal lain` : `and ${V.alerts.length - 1} more`) : ''}</small></p>${I.chev.replace('chev', '')}</button>` : ''}
${sec(t('mills'), `<span class="lab">${run} / ${sn.length} ${isId() ? 'jalan' : 'running'}</span>`)}
${sn.map((s, i) => { const st = V.status(s); return `<button class="row reveal" data-mill="${s.id}" style="animation-delay:${0.1 + i * 0.07}s">${siloSvg(s)}<div class="main"><div class="t">${esc(s.name)}</div><div class="s"><span class="nw">${state(st)}</span><span class="nw">· ${tn(s.riceKg)} ${t('of')} ${fmt(s.cap, 0)} t</span></div></div>${V.money ? `<div class="r ${s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'}">${sg(s.margin)}<small>${t('perkg')}</small></div>` : ''}${I.chev}</button>`; }).join('')}${addMillBtn(false)}
${o ? `${sec(t('decide'), `<button data-go="margin">${t('open')}</button>`)}<button class="decide" data-go="margin"><div class="v"><b class="${o.cls}">${o.v}</b><span class="lab">${esc(o.s.name)}</span></div><p>${isId() ? `Gabah ${rp(S.calc.paddy)}, titik impas ${rp(o.b)}.` : `Paddy ${rp(S.calc.paddy)}, break-even ${rp(o.b)}.`}</p>
<div class="scale"><span class="tk"></span><span class="base"></span>${hpp ? `<span class="hp" style="left:${pos(hpp)}%"><span>${t('hpp')}</span></span>` : ''}<span class="be" style="left:${pos(o.b)}%"><span>${t('be')}</span></span><span class="mk" style="left:3%" data-left="${pos(S.calc.paddy)}"></span></div></button>` : ''}
${V.canSee('buy') || V.money ? sec(t('atGate')) + gateBlock() : ''}
${sec(t('weather'))}<div data-wx>${weatherBlock()}</div>
${sec(t('price30'))}${price30Block()}
${V.money ? sec(t('week')) + weekBlock('pw') + sec(t('cal')) + calBlock() : ''}
${sec(t('today'))}${timelineBlock()}
${V.canSee('stock') ? sec(t('farmers')) + farmerBlock() : ''}
${owedSummary(false)}${V.canSee('report') ? `<div style="margin:14px 0 0">${reportBtn()}</div>` : ''}
${V.tax && V.money ? sec(t('tax')) + taxBlock() : ''}
${sn.length > 1 && V.money ? sec(t('compare')) + cmpRows() : ''}
<div style="height:24px"></div>`;
  roll($('ph-r'), fmt(rice / 1000, 1));
  sn.forEach((s, i) => roll($('mc-' + i), fmt(s.riceKg / 1000, 1) + ' t'));
  carSetup();
  if (V.money) roll($('ph-p'), jt(pr));
  roll($('ph-i'), fmt(pin / 1000, 1) + ' t');
  anim($('p-home'));
}
function millBody(s, web) {
  const r = V.roles(s.id), money = M.can(r, 'money');
  const stock = M.can(r, 'stock');
  const part = (title, html) => (web ? `<div class="wsec" style="margin-top:36px"><span>${title}</span></div>${html}` : sec(title) + html);
  return {
    figs: `${money ? `<div><span class="lab">${t('margin')}</span><b class="${s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'}">${sg(s.margin)}</b></div>` : ''}<div><span class="lab">${t('yield')}</span><b>${pct(s.yieldToday ?? s.terms.yield)}</b></div><div><span class="lab">${t('riceToday')}</span><b>${tn(s.riceKg)}</b></div>${stock ? `<div><span class="lab">${t('stockRice')}</span><b>${tn(s.stock.rice)}</b></div>` : ''}`,
    money: money ? part(t('moneyKg'), moneyBlock(s)) : '',
    quality: stock ? part(t('quality'), qualityBlock(s)) : '',
    machines: s.machines.length ? part(t('machines'), machTiles(s)) : '',
    stock: stock ? part(t('stock'), stockBlock(s.stock)) : '',
    buys: M.can(r, 'buy') || money ? part(t('buys'), buysBlock(s)) : '',
  };
}
function pMill() {
  const s = V.snapOf(S.mill);
  if (!s) return pShow('home');
  const b = millBody(s, false);
  $('p-mill').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button><span class="d">${fmt(s.cap, 0)} t / ${isId() ? 'hari' : 'day'}</span></div>
<h1 class="mt">${esc(s.name)}</h1><div class="dstate">${state(V.status(s))}<span>${t('yield')} ${pct(s.terms.yield)}</span></div>
<div style="margin:26px -4px 6px">${flowSvg(s)}</div>
<div class="figs" style="border-top:1px solid var(--line);margin-top:14px">${b.figs}</div>
${b.money}${b.quality}${b.machines}${b.stock}${b.buys}<div style="height:24px"></div>`;
  anim($('p-mill'));
}
function pMargin() {
  if (!S.calc) { $('p-margin').innerHTML = `<p class="lab" style="padding:40px 0">${t('noData')}</p>`; return; }
  const o = calcOut();
  $('p-margin').innerHTML = `<div class="ptop"><span class="d">${dateLong(V.day)}</span></div><h1 class="ttl">${t('mTitle')}</h1><p class="lab" style="font-size:16px;max-width:32ch">${t('mSub')}</p>
${V.snaps.length > 1 ? `<div class="seg" role="group" style="margin-top:18px">${V.snaps.map((s) => `<button data-cm="${s.id}" aria-pressed="${S.calc.m === s.id}">${esc(s.name)}</button>`).join('')}</div>` : ''}
<div style="padding:26px 0 18px;border-bottom:1px solid var(--line)"><div class="verdict big reveal ${o.cls}" id="pc-v">${o.v}</div><div class="g ${o.cls}" id="pc-g" style="font-size:26px;letter-spacing:-.03em;margin-top:10px">${sg(o.g)} / kg</div><p class="lab" id="pc-p" style="font-size:15.5px;margin-top:6px">${o.p}</p></div>
${sliders('pc')}
<div class="duo" style="border-top:0"><div><span class="lab">${t('be')}</span><b id="pc-be">${rp(o.b)}</b></div><div><span class="lab">${t('month')}</span><b id="pc-mo" class="${o.month >= 0 ? 'pos' : 'neg'}">${jt(o.month)}</b></div></div><div style="height:24px"></div>`;
}
// ------------------------------------------------------------ oversight: approvals, cash, warning signs, changes

const who = (uid) => (uid && V.names.get(uid)) || t('someone');
const when = (ts) => `${dateShort(M.dayKey(ts))} ${M.clock(ts)}`;
const farmerName = (id) => S.data.farmers.find((f) => f.id === id)?.name || '–';
/** Names for a warning sign, for its text. */
function sigNames(g) {
  return { who: who(g.by), millName: V.snapOf(g.mill)?.name || '', farmer: g.farmerId ? farmerName(g.farmerId) : '', itemName: g.item ? (t('items')[g.item] || g.item).toLowerCase() : '' };
}
const photoBtn = (r) => (r.photo || r._photo ? `<button class="wa" data-photo="${esc(r.photo || '')}" data-photoid="${esc(r.id)}" aria-label="${t('photoBtn')}">${I.camera}</button>` : '');

function okBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const ok = V.ok, owner = V.owner;
  const top = `<div class="duo owed"><div><span class="lab">${t('okWaiting')}</span><b class="${ok.count ? 'wrn' : ''}">${ok.count}</b><small class="lab">${owner ? t('okForYou') : t('okWaitOwner')}</small></div><div><span class="lab">${t('okLimit')}</span><b>${V.limit ? jt(V.limit) : t('okLimitOff')}</b><small class="lab">${V.limit ? rp(V.limit) : t('okLimitOffS')}</small></div></div>`;
  const acts = (table, r) => (owner ? `<div class="acts" style="display:flex;gap:10px;margin-top:10px"><button class="pill k sm" data-okyes="${table}:${r.id}">${I.ok}${table === 'pay' ? t('okPayYes') : t('okYes')}</button>${table === 'pay' ? '' : `<button class="pill o sm" data-okno="${table}:${r.id}">${t('okNo')}</button>`}</div>` : `<div class="s" style="margin-top:4px">${t('okWaitOwner')}</div>`);
  const item = (title, sub, amt, table, r, extra = '') => `<div class="row okr" style="align-items:flex-start"><div class="main"><div class="t" style="font-size:16px">${title}</div><div class="s" style="display:block">${sub}</div>${acts(table, r)}</div><div class="r">${amt}</div>${extra}</div>`;
  const adv = ok.adv.map((r) => item(esc(farmerName(r.farmer_id)), `${t('advGiven')} · ${t('okAsked')(esc(who(r.created_by)), when(r.created_at))}${r.note ? ' · ' + esc(r.note) : ''}`, rp(Number(r.amount_rp)), 'advances', r)).join('');
  const exp = ok.exp.map((r) => item(t('expKinds')[r.kind] || esc(r.kind), `${millName(r.mill_id)}${t('okAsked')(esc(who(r.created_by)), when(r.created_at))}${r.note ? ' · ' + esc(r.note) : ''}`, rp(Number(r.amount_rp)), 'expenses', r)).join('');
  const pay = ok.pay.map((r) => item(esc(farmerName(r.farmer_id)), `${millName(r.mill_id)}${fmt(Number(r.net_kg))} kg · ${rp(r.price_per_kg)}/kg · ${t('okBought')(esc(who(r.created_by)), when(r.created_at))}`, rp(Number(r.total_rp) - Number(r.advance_rp || 0)), 'pay', r, photoBtn(r))).join('');
  const lists = ok.count ? (adv ? part(t('okAdv'), adv) : '') + (exp ? part(t('okExp'), exp) : '') + (pay ? part(t('okPay'), pay) : '') : `<p class="lab" style="padding:18px 0">${t('okNone')}</p>`;
  const rules = owner ? part(t('okRulesT'), `<form class="set" data-form="rules" style="border:0;padding-top:0"><label class="fld"><span>${t('okLimitL')}</span><input name="limit" type="number" inputmode="numeric" step="1" min="1" max="100000000000" value="${esc(V.limit ?? '')}" placeholder="${t('okLimitOff')}"></label><p class="lab">${t('okLimitHint')}</p><button class="pill k" type="submit">${t('saveSet')}</button></form>
${V.mills.map((m) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${t('photoRule')}</div><div class="s">${esc(m.name)} · ${m.need_photo ? t('photoOn') : t('photoOff')}</div></div><button class="sw" role="switch" aria-checked="${!!m.need_photo}" aria-label="${t('photoRule')}: ${esc(m.name)}" data-photorule="${m.id}"></button></div>`).join('')}`) : '';
  return top + lists + rules;
}

function cashBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const at = canAt('cashCount');
  const last = new Map();
  for (const c of V.cash) if (!last.has(c.mill_id)) last.set(c.mill_id, c);
  const lastAll = [...last.values()];
  const short = lastAll.filter((c) => c.diff != null && c.diff < -10000).reduce((a, c) => a - c.diff, 0);
  const diffTxt = (c) => (c.diff == null ? t('cashFirst') : Math.abs(c.diff) <= 10000 ? (c.diff === 0 ? t('cashExact') : t('cashNear')(rp(c.diff))) : c.diff < 0 ? t('cashShortL')(rp(-c.diff)) : t('cashOverL')(rp(c.diff)));
  const diffCls = (c) => (c.diff == null || Math.abs(c.diff) <= 10000 ? '' : c.diff < 0 ? 'neg' : 'wrn');
  const top = `<div class="duo owed"><div><span class="lab">${t('cashLast')}</span><b>${lastAll.length ? jt(lastAll.reduce((a, c) => a + Number(c.counted_rp), 0)) : '–'}</b><small class="lab">${lastAll.length ? when(lastAll.reduce((a, c) => (c.created_at > a ? c.created_at : a), '')) : t('cashNone')}</small></div><div><span class="lab">${t('cashShortT')}</span><b class="${short ? 'neg' : ''}">${short ? jt(short) : 'Rp0'}</b><small class="lab">${t('cashShortS')}</small></div></div>`;
  const form = at.length ? part(t('cashCountT'), `<form class="set" data-form="cash" style="border:0;padding-top:0">${millSel(at)}${fieldB('counted_rp', t('cashCountL'), 'required min="0" max="1000000000000"', 'number')}${fieldB('note', t('note'), 'maxlength="200"')}<p class="lab">${t('cashHint')}</p><button class="pill k" type="submit">${t('cashSave')}</button></form>`) : '';
  const parts = (c) => (c.parts ? `<details class="parts"><summary>${t('partsT')}</summary>${Object.entries(t('cashParts')).map(([k, l]) => `<div><span>${l}</span><b>${['paddy', 'expenses', 'advances'].includes(k) ? '−' : k === 'opening' ? '' : '+'}${rp(Number(c.parts[k] || 0))}</b></div>`).join('')}<div class="sum"><span>${t('cashShouldL')}</span><b>${rp(Number(c.expected_rp))}</b></div></details>` : '');
  const rows = V.cash.slice(0, 60).map((c) => `<div class="row cw" style="align-items:flex-start"><div class="main"><div class="t" style="font-size:16px">${rp(Number(c.counted_rp))}</div><div class="s" style="display:block">${millName(c.mill_id)}${when(c.created_at)} · ${esc(who(c.created_by))}${c.note ? ' · ' + esc(c.note) : ''}${pend(c)}</div></div><div class="r"><span class="${diffCls(c)}">${diffTxt(c)}</span>${c.expected_rp != null ? `<small>${t('cashShould')(rp(Number(c.expected_rp)))}</small>` : ''}</div>${V.owner && !c._pending ? `<button class="gx" data-hide="cash_counts:${c.id}" aria-label="${t('hideRow')}">${I.x}</button>` : ''}${parts(c)}</div>`).join('');
  return top + form + part(t('cashAll'), rows || `<p class="lab" style="padding:14px 0">${t('cashNone')}</p>`);
}

function sigBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const list = V.sig.map((g) => ({ ...g, ...sigNames(g) }));
  const open = list.filter((g) => !S.dismissed.has(g.id)), seen = list.filter((g) => S.dismissed.has(g.id));
  const bad = open.filter((g) => g.level === 'bad').length;
  const top = `<div class="duo owed"><div><span class="lab">${t('sigOpen')}</span><b class="${bad ? 'neg' : open.length ? 'wrn' : ''}">${open.length}</b><small class="lab">${t('sigWeek')}</small></div><div><span class="lab">${t('sigChecked')}</span><b>${seen.length}</b><small class="lab">${t('sigCheckedS')}</small></div></div><p class="lab" style="margin:12px 0 0">${t('sigHint')}</p>`;
  const row = (g, k) => {
    const [h, p] = t('sig')[g.kind](g, F);
    const photo = g.kind === 'twice' || g.kind === 'priceHigh' ? photoBtn(S.data.buys.find((b) => b.id === g.id.split(':')[1]) || {}) : '';
    return `<div class="row reveal" style="animation-delay:${Math.min(k, 8) * 0.05}s;align-items:flex-start"><span class="dot" style="margin-top:9px;color:var(--${g.level})"></span><div class="main"><div class="t">${esc(h)}</div><div class="s" style="display:block">${esc(p)} <span class="nw">${when(g.at)}</span></div>${S.dismissed.has(g.id) ? '' : `<div class="acts" style="display:flex;gap:18px;margin-top:8px"><button class="swap" data-done="${esc(g.id)}">${t('sigDone')}</button></div>`}</div>${photo}</div>`;
  };
  return top + part(t('sigOpenL'), open.length ? open.map(row).join('') : `<p class="lab" style="padding:14px 0">${t('sigNone')}</p>`) + (seen.length ? part(t('sigSeenL'), seen.slice(0, 20).map(row).join('')) : '');
}

/** One line of the change list, in words. */
function logLine(a) {
  const ch = a.changed || [];
  const k = a.action === 'DELETE' ? 'DELETE' : ['deleted_at', 'pay_ok_at', 'approved_at', 'paid', 'closed_at', 'done_at', 'last_service_on'].find((x) => ch.includes(x)) || 'other';
  const thing = t('logThing')[a.table_name] || a.table_name;
  const f = a.fields || {};
  const amt = f.amount_rp ?? (f.total_rp != null ? Number(f.total_rp) - Number(f.advance_rp || 0) : null) ?? f.counted_rp;
  const what = f.gross_kg != null ? `${fmt(Number(f.gross_kg))} kg` : f.kg != null ? `${fmt(Number(f.kg))} kg` : f.rice_kg != null ? `${fmt(Number(f.rice_kg))} kg` : f.name ? esc(f.name) : f.plate ? esc(f.plate) : f.email ? esc(f.email) : '';
  const extra = k === 'other' && ch.length ? ` (${ch.map((c) => t('logField')[c] || esc(c)).join(', ')})` : '';
  return { k, text: `<b>${esc(a.email ? a.email.split('@')[0] : t('someone'))}</b> ${t('logVerb')[k]} ${thing}${what ? ' ' + what : ''}${extra}`, amt, bad: k === 'deleted_at' || k === 'DELETE' };
}
function logBody(web) {
  const rows = S.data.activity || [];
  const people = [...new Map(rows.filter((a) => a.user_id).map((a) => [a.user_id, a.email])).entries()];
  const shown = rows.filter((a) => !S.logWho || a.user_id === S.logWho).slice(0, 200);
  const hides = rows.filter((a) => (a.changed || []).includes('deleted_at')).length;
  const top = `<div class="duo owed"><div><span class="lab">${t('logN')}</span><b>${rows.length}</b><small class="lab">${t('log30')}</small></div><div><span class="lab">${t('logHides')}</span><b class="${hides ? 'wrn' : ''}">${hides}</b><small class="lab">${t('log30')}</small></div></div><p class="lab" style="margin:12px 0 0">${t('logHint')}</p>`;
  const pick = people.length > 1 ? `<label class="fld" style="margin-top:14px"><span>${t('logWhoL')}</span><select data-logwho><option value="">${t('logAll')}</option>${people.map(([id, e]) => `<option value="${esc(id)}" ${S.logWho === id ? 'selected' : ''}>${esc(e || t('someone'))}</option>`).join('')}</select></label>` : '';
  let lastDay = '';
  const list = shown.map((a) => {
    const l = logLine(a), day = M.dayKey(a.at);
    const head = day !== lastDay ? `<div class="lday">${dateLong(day)}</div>` : '';
    lastDay = day;
    return `${head}<div class="row log"><span class="dot ${l.bad ? 'neg' : ''}" style="color:${l.bad ? 'var(--bad)' : 'var(--ink3)'}"></span><div class="main"><div class="s" style="display:block;color:var(--ink);font-size:15px">${l.text}</div><div class="s">${M.clock(a.at)}${a.fields?.mill_id && V.snaps.length > 1 ? ' · ' + esc(V.snapOf(a.fields.mill_id)?.name || '') : ''}</div></div>${l.amt != null ? `<div class="r" style="font-size:15px">${rp(Number(l.amt))}</div>` : ''}</div>`;
  }).join('');
  return top + pick + (web ? wsec(t('logList')) : sec(t('logList'))) + (list || `<p class="lab" style="padding:14px 0">${t('logNone')}</p>`);
}

function watchBody(web) {
  const tabs = V.watch;
  if (!tabs.length) return `<p class="lab">${t('noPermission')}</p>`;
  if (!tabs.includes(S.watch)) S.watch = tabs[0];
  const badge = (k) => (k === 'ok' && V.ok.count ? `<span class="nb">${V.ok.count}</span>` : k === 'sig' && V.sig.filter((g) => !S.dismissed.has(g.id)).length ? `<span class="nb">${V.sig.filter((g) => !S.dismissed.has(g.id)).length}</span>` : '');
  const seg = tabs.length > 1 ? `<div class="seg segx" role="group" style="margin:16px 0 6px">${tabs.map((k) => `<button data-watch="${k}" aria-pressed="${S.watch === k}">${t('watchTabs')[k]}${badge(k)}</button>`).join('')}</div>` : '';
  const body = { ok: okBody, cash: cashBody, sig: sigBody, log: logBody }[S.watch](web);
  return seg + `<div class="wbody">${body}</div>`;
}
// ------------------------------------------------------------ permits and tax

const permitWord = (k) => (t('permitKinds')[k] || t('permitKinds').other);
function permitState(p) {
  if (p.state === 'gone') return `<span class="neg">${t('permitGone')(p.daysLeft)}</span>`;
  if (p.state === 'soon') return `<span class="wrn">${t('permitSoon')(p.daysLeft)}</span>`;
  if (p.state === 'ok') return t('permitOk')(dateYear(p.expires_on));
  return t('permitForever');
}
function permitBody(web) {
  const part = (title, html) => (web ? wsec(title) + html : sec(title) + html);
  const can = V.canSee('permitsAdd');
  const rows = V.permits.map((p) => `<div class="row pmt" style="align-items:flex-start"><div class="main"><div class="t" style="font-size:16px">${esc(p.name)}</div><div class="s" style="display:block">${p.mill_id ? esc(V.snapOf(p.mill_id)?.name || '') : t('allBiz')}${p.number ? ' · ' + esc(p.number) : ''}</div><div class="s" style="display:block;margin-top:2px">${permitState(p)}</div>${can ? `<div class="acts" style="display:flex;gap:18px;margin-top:8px">${p.expires_on ? `<button class="swap" style="color:var(--ink)" data-permit="${p.kind}" data-renew="${p.id}">${t('permitRenew')}</button>` : ''}<button class="swap" data-hide="permits:${p.id}">${t('hideRow')}</button></div>` : ''}</div></div>`).join('');
  const have = new Set(V.permits.map((p) => p.kind));
  const miss = M.PERMIT_CORE.filter((k) => !have.has(k));
  const sugg = can && miss.length ? part(t('permitSuggest'), miss.map((k) => `<button class="row" data-permit="${k}"><span class="pls" style="color:var(--ink)">${I.plus}</span><div class="main"><div class="t" style="font-size:16px">${permitWord(k)[0]}</div><div class="s" style="display:block">${permitWord(k)[1]}</div></div>${I.chev}</button>`).join('')) : '';
  return part(t('permitsT'), (rows || `<p class="lab" style="padding:14px 0">${t('permitNone')}</p>`) + (can ? `<button class="pill y" style="margin:16px 0 4px" data-permit="other">${I.plus}${t('permitAdd')}</button>` : '')) + sugg + `<p class="e-note">${t('permitAdvice')}</p>`;
}
function taxHow() {
  const x = V.tax, p = x?.plan;
  if (!p) return '';
  const line = (a, b, cls = '') => `<div class="e-tr"><i style="background:transparent"></i><span>${a}</span><b class="${cls}">${b}</b></div>`;
  const notes = [];
  if (p.why) notes.push(`<p class="e-note wrn">${typeof t('taxWhy')[p.why] === 'function' ? t('taxWhy')[p.why](p.until) : t('taxWhy')[p.why]}</p>`);
  else if (p.regime === 'final05' && p.until) notes.push(`<p class="e-note">${t('taxUntil')(p.until)}</p>`);
  else if (p.regime === 'final05' && p.entity === 'person') notes.push(`<p class="e-note">${t('taxPerson')}</p>`);
  if (p.final && p.over) notes.push(`<p class="e-note wrn">${t('taxOver')}</p>`);
  if (p.final && p.overLast) notes.push(`<p class="e-note wrn">${t('taxOverLast')}</p>`);
  if (p.otherRp > 0) notes.push(`<p class="e-note">${t('taxOther')(rp(p.otherRp))}</p>`);
  const body = p.final ? line(t('howMonth')(monthName(x.month, x.year)), rp(p.monthRp)) + line(t('howBefore'), rp(p.beforeRp)) + (p.free && p.beforeRp < p.free ? line(t('howFree'), '−' + rp(Math.min(p.free, p.beforeRp + p.monthRp) - p.beforeRp)) : '') + (p.free ? line(t('howFreeLeft'), rp(p.freeLeft)) : '') + line(t('howBase'), rp(p.base)) + line(t('howTax'), rp(p.tax), 'k') + `<p class="e-note">${t('taxNoReport')}</p>` : `<p class="e-note">${t('howNormal')}</p>`;
  const y = x.yearly;
  return `<div class="how">${body}${notes.join('')}<p class="e-note">${t('taxYearly')(y.year, dateShort(y.due), y.daysLeft)}</p><p class="e-note">${t('taxAdvice')}</p></div>`;
}
function taxForm() {
  if (!V.canSee('tax') || !S.data.tax) return '';
  const x = S.data.tax, y = Number(V.day.slice(0, 4));
  const field = (name, label, value, extra = '') => `<label class="fld"><span>${label}</span><input name="${name}" type="number" inputmode="numeric" step="1" min="0" value="${esc(value ?? 0)}" ${extra}></label>`;
  const sel = (name, label, opts, val) => `<label class="fld"><span>${label}</span><select name="${name}">${Object.entries(opts).map(([k, w]) => `<option value="${k}" ${val === k ? 'selected' : ''}>${w}</option>`).join('')}</select></label>`;
  return `<form class="set" data-form="tax"><h2 class="sec">${t('taxSetT')}</h2>${sel('entity', t('entityL'), t('entities'), x.entity || 'person')}${sel('regime', t('regimeL'), t('regimes'), x.regime || 'final05')}
<label class="fld"><span>${t('regL')}</span><input name="registered_on" type="date" min="1950-01-01" max="${V.day}" value="${esc(x.registered_on || '')}"></label>
${field('prior_turnover_rp', t('priorL')(y), Number(x.prior_year) === y ? x.prior_turnover_rp : 0, 'max="1000000000000"')}<p class="lab" style="margin:-4px 0 10px">${t('priorHint')}</p>
<h2 class="sec">${t('taxSet')}</h2>${field('pph21_monthly', 'PPh 21', x.pph21_monthly, 'max="100000000000"')}${field('pph23_monthly', 'PPh 23', x.pph23_monthly, 'max="100000000000"')}${field('pph25_monthly', 'PPh 25', x.pph25_monthly, 'max="100000000000"')}<button class="pill k" type="submit">${t('saveSet')}</button></form>`;
}
function legalBody(web) {
  const part = (title, html) => (web ? wsec(title, '', 24) + html : sec(title) + html);
  const tax = V.tax && V.money ? part(t('tax'), taxBlock() + taxHow()) + taxForm() : '';
  return web ? `<div class="wlegal"><div>${tax}</div><div>${V.canSee('permitsSee') ? permitBody(true) : ''}</div></div>` : tax + (V.canSee('permitsSee') ? permitBody(false) : '');
}
function pLegal() {
  $('p-legal').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button></div><h1 class="ttl">${t('legalT')}</h1><p class="lab" style="font-size:16px">${t('legalS')}</p>${legalBody(false)}<div style="height:24px"></div>`;
  anim($('p-legal'));
}
function wLegal() { $('wm').innerHTML = `${wBar(t('legalT'))}<div class="wh"><div><h1>${t('legalT')}</h1><p>${t('legalS')}</p></div></div>${legalBody(true)}`; anim($('wm')); }
function permitSheet(kind, renewId) {
  Fx.kind = 'permit';
  const old = renewId ? V.permits.find((p) => p.id === renewId) : null;
  const k = old?.kind || (M.PERMIT_KINDS.includes(kind) ? kind : 'other');
  const mills = V.mills.filter((m) => M.can(V.roles(m.id), 'permitsAdd'));
  const all = M.can(M.rolesFor(S.mine, S.email, S.orgId, null), 'permitsAdd');
  const millOpts = `${all ? `<option value="">${t('allBiz')}</option>` : ''}${mills.map((m) => `<option value="${m.id}" ${old?.mill_id === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}`;
  sh().innerHTML = `<div class="grab"></div><div class="shd" style="justify-content:space-between"><h2 style="padding-left:10px">${old ? t('permitRenew') : t('permitAdd')}</h2><button data-close aria-label="${t('close')}">${I.x}</button></div>
<form class="set" data-form="permit" data-renew="${esc(old?.id || '')}" style="border:0;padding-top:4px">
<label class="fld"><span>${t('permitKind')}</span><select name="kind" data-pkind>${M.PERMIT_KINDS.map((x) => `<option value="${x}" ${x === k ? 'selected' : ''}>${permitWord(x)[0]}</option>`).join('')}</select></label>
${fieldB('name', t('permitName'), 'required maxlength="80" autocomplete="off"', 'text', old?.name || (k === 'other' ? '' : permitWord(k)[0]))}
${mills.length + (all ? 1 : 0) > 1 ? `<label class="fld"><span>${t('mills')}</span><select name="mill_id">${millOpts}</select></label>` : `<input type="hidden" name="mill_id" value="${all ? '' : mills[0]?.id || ''}">`}
${fieldB('number', t('permitNo'), 'maxlength="60" autocomplete="off"', 'text', old?.number || '')}
${fieldB('issued_on', t('permitFrom'), 'min="1950-01-01" max="2100-01-01"', 'date', old ? V.day : '')}
${fieldB('expires_on', t('permitUntil'), 'min="1950-01-01" max="2100-01-01"', 'date', '')}
${fieldB('note', t('note'), 'maxlength="200" autocomplete="off"', 'text', '')}
<p class="lab" style="margin:10px 0 12px" data-phint>${esc(permitWord(k)[1])}</p><button class="pill y" style="width:100%" type="submit">${I.ok}${t('saveSet')}</button></form>`;
  sheet(true);
}

function pWatch() {
  $('p-watch').innerHTML = `<div class="ptop dhd"><button class="back" data-back aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button></div><h1 class="ttl">${t('watchT')}</h1><p class="lab" style="font-size:16px">${t('watchS')}</p>${watchBody(false)}<div style="height:24px"></div>`;
  anim($('p-watch'));
}
function wWatch() { $('wm').innerHTML = `${wBar(t('watchT'))}<div class="wh"><div><h1>${t('watchT')}</h1><p>${t('watchS')}</p></div></div><div style="max-width:860px">${watchBody(true)}</div>`; anim($('wm')); }

/** A scale photo, full screen. */
async function showPhoto(path, id) {
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', t('photoBtn'));
  const r = S.data.buys.find((b) => b.id === id) || (S.data.owedBuys || []).find((b) => b.id === id);
  lb.innerHTML = `<div class="lbin"><div class="lbt"><span>${r ? esc(farmerName(r.farmer_id)) + ' · ' + fmt(Number(r.gross_kg)) + ' kg · ' + when(r.created_at) : t('photoBtn')}</span><button data-lbclose aria-label="${t('close')}">${I.x}</button></div><div class="lbimg"><span class="lab">${t('loading')}</span></div><p class="lab">${r ? t('photoBy')(esc(who(r.created_by))) : ''}</p></div>`;
  document.body.appendChild(lb);
  requestAnimationFrame(() => lb.classList.add('on'));
  const box = lb.querySelector('.lbimg');
  try {
    const src = r?._photo || (path ? await db.photoUrl(path) : null);
    if (!src) throw new Error('none');
    const img = new Image();
    img.alt = t('photoBtn');
    img.onload = () => { box.innerHTML = ''; box.appendChild(img); };
    img.onerror = () => { box.innerHTML = `<span class="lab">${t('photoErr')}</span>`; };
    img.src = src;
  } catch (e) { box.innerHTML = `<span class="lab">${db.isNetErr(e) ? t('needSignal') : t('photoErr')}</span>`; }
}
function closePhoto() { document.querySelectorAll('.lb').forEach((x) => { x.classList.remove('on'); setTimeout(() => x.remove(), 250); }); }

/** A photo from the camera, made small enough to send on a weak signal (under 350 KB). */
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    let side = 1280, q = 0.72, out = '';
    for (let tries = 0; tries < 6; tries++) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q);
      if (out.length * 0.75 < 350000) return out;
      side = Math.round(side * 0.8); q = Math.max(0.45, q - 0.08);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

function pAlerts() {
  $('p-alerts').innerHTML = `<div class="ptop"><span class="d">${dateLong(V.day)}</span></div><h1 class="ttl">${t('aTitle')}</h1><p class="lab" style="font-size:16px;margin-bottom:8px">${t('aSub')}</p>${alertRows()}`;
}
function pMore() {
  const link = (v, icon, title, sub) => `<button class="row" data-go="${v}"><span style="color:var(--ink)">${icon}</span><div class="main"><div class="t">${title}</div><div class="s">${sub}</div></div>${I.chev}</button>`;
  $('p-more').innerHTML = `<div class="ptop"><span class="d">${esc(S.email)}</span></div><h1 class="ttl">${t('settings')}</h1>${pendingBar()}
${V.watch.length ? link('watch', I.shield, t('watchT') + (V.owner && V.ok.count ? ` <span class="nb">${V.ok.count}</span>` : ''), t('watchS')) : ''}${V.money ? link('money', I.wallet, t('moneyT'), t('moneyS')) : ''}${V.legal ? link('legal', I.doc, t('legalT') + (V.permits.some((p) => p.state === 'gone' || (p.state === 'soon' && p.daysLeft <= 30)) ? ` <span class="nb">${V.permits.filter((p) => p.state === 'gone' || (p.state === 'soon' && p.daysLeft <= 30)).length}</span>` : ''), t('legalS')) : ''}${V.books.length ? link('books', I.book, t('booksT'), t('booksS')) : ''}${V.canSee('history') ? link('history', I.list, t('historyT'), t('historyS')) : ''}${V.canSee('report') ? `<div style="margin:14px 0 4px">${reportBtn()}</div>` : ''}${settingsBody()}`;
  if (!S.mfa) loadMfa();
}
function pNav() {
  const tabs = [['home', I.home, t('nHome')], ...(V.money ? [['margin', I.coin, t('nMargin')]] : []), ['add'], ['alerts', I.bell, t('nAlerts')], ['more', I.more, t('nMore')]];
  $('pnav').innerHTML = tabs.map((n) => (n[0] === 'add' ? (addKinds().length ? `<button class="add" data-add aria-label="${t('add')}">${I.plus}</button>` : '') : `<button data-tab="${n[0]}" ${S.pv === n[0] || (S.pv === 'mill' && n[0] === 'home') || ((S.pv === 'money' || S.pv === 'history' || S.pv === 'books' || S.pv === 'watch' || S.pv === 'legal') && n[0] === S.back) ? 'aria-current="page"' : ''}>${n[1]}${n[0] === 'alerts' && V.alerts.length ? `<span class="n">${V.alerts.length}</span>` : ''}<span>${n[2]}</span></button>`)).join('');
}
const PR = { home: pHome, mill: pMill, margin: pMargin, alerts: pAlerts, more: pMore, money: pMoney, history: pHistory, books: pBooks, watch: pWatch, legal: pLegal };
function pShow(v, how = 'in-tab') {
  if ((v === 'margin' || v === 'money') && !V.money) v = 'home';
  if (v === 'books' && !V.books.length) v = 'home';
  if (v === 'watch' && !V.watch.length) v = 'home';
  if (v === 'legal' && !V.legal) v = 'home';
  const sub = (x) => x === 'money' || x === 'history' || x === 'books' || x === 'watch' || x === 'legal';
  if (sub(v) && S.pv !== v && !sub(S.pv)) S.back = S.pv === 'more' ? 'more' : 'home';
  S.pv = v;
  document.querySelectorAll('.pv').forEach((e) => {
    const on = e.id === 'p-' + v;
    e.hidden = !on;
    e.classList.remove('in-tab', 'in-push', 'in-pop');
    if (on) { void e.offsetWidth; e.classList.add(how); }
  });
  PR[v]();
  const el = $('p-' + v);
  if (how !== 'keep') el.scrollTop = 0;
  pNav();
}
function carSetup() {
  const c = $('car');
  if (!c) return;
  const cards = [...c.children];
  const upd = () => {
    const x = c.scrollLeft;
    let best = 0, bd = 1e9;
    cards.forEach((k, i) => { const d = Math.abs(k.offsetLeft - c.offsetLeft - 20 - x); if (d < bd) { bd = d; best = i; } });
    cards.forEach((k, i) => k.classList.toggle('on', i === best));
    document.querySelectorAll('[data-cdot]').forEach((b, i) => b.setAttribute('aria-pressed', i === best));
  };
  upd();
  let r;
  c.addEventListener('scroll', () => { cancelAnimationFrame(r); r = requestAnimationFrame(upd); }, { passive: true });
}

// ------------------------------------------------------------ web

function wSide() {
  const nv = [['overview', I.grid, t('overview'), 'O'], ...(V.money ? [['margin', I.coin, t('nMargin'), 'U'], ['money', I.wallet, t('moneyT'), 'B']] : []), ...(V.books.length ? [['books', I.book, t('booksT'), 'K']] : []), ...(V.watch.length ? [['watch', I.shield, t('watchT'), 'P']] : []), ...(V.legal ? [['legal', I.doc, t('legalT'), 'L']] : []), ['history', I.list, t('historyT'), 'R'], ['alerts', I.bell, t('nAlerts'), ''], ['more', I.more, t('settings'), '']];
  $('wside').innerHTML = `<div class="brand">${I.mill}Giling</div>
${S.orgs.length ? `<div class="lab" style="padding:0 10px 10px">${esc(S.orgs.find((o) => o.id === S.orgId)?.name || '')}</div>` : ''}
${nv.map((n) => `<button class="nv" data-wv="${n[0]}" ${S.wv === n[0] ? 'aria-current="page"' : ''}>${n[1]}${n[2]}${n[0] === 'alerts' && V.alerts.length ? `<span class="c">${V.alerts.length}</span>` : n[3] ? `<span class="k">${n[3]}</span>` : ''}</button>`).join('')}
<div class="gl">${t('mills')}</div>
${V.snaps.map((s, i) => `<button class="nv" data-wmill="${s.id}" ${S.wv === 'mill' && S.mill === s.id ? 'aria-current="page"' : ''}><span class="${stCls(V.status(s))}" style="display:inline-flex;width:22px;justify-content:center"><span class="dot"></span></span>${esc(s.name)}${i < 9 ? `<span class="k">${i + 1}</span>` : ''}</button>`).join('')}
${addMillBtn(true)}
<div class="foot">${addKinds().length ? `<button class="pill y" data-add style="width:100%">${I.plus}${t('add')}</button>` : ''}<div class="lang" role="group" style="justify-content:space-between"><button data-lang="id" aria-pressed="${isId()}">ID</button><button data-lang="en" aria-pressed="${!isId()}">EN</button></div></div>`;
}
function wBar(c) { return `<div class="wbar"><span class="crumb">Giling / <b>${esc(c)}</b></span><span class="sp"></span><span class="lab">${t('keys')}</span></div>`; }
const wsec = (title, extra = '', top = 40) => `<div class="wsec" style="margin-top:${top}px"><span>${title}</span>${extra}</div>`;
function wOverview() {
  const sn = V.snaps;
  const rice = sn.reduce((a, s) => a + s.riceKg, 0), cap = sn.reduce((a, s) => a + s.cap, 0), pin = sn.reduce((a, s) => a + s.paddyInKg, 0);
  const pr = sn.some((s) => s.profitToday == null) ? null : sn.reduce((a, s) => a + s.profitToday, 0);
  const farmersN = sn.reduce((a, s) => a + s.farmersToday, 0);
  const o = V.money && S.calc ? calcOut() : null;
  const run = sn.filter((s) => V.status(s) !== 'pause').length;
  $('wm').innerHTML = `${wBar(t('overview'))}${pendingBar()}<div>${marquee()}</div><div class="wh"><div><h1>${t('hello')('')}</h1><p>${dateLong(V.day)}. ${t('millsN')(run, sn.length)}</p></div><div style="display:flex;gap:10px;flex-wrap:wrap">${reportBtn()}${o ? `<button class="pill k" data-wv="margin">${t('decide')} <span style="opacity:.7">${o.v}</span></button>` : ''}</div></div>
<div class="kpis"><div><span class="lab">${t('riceToday')}</span><b id="w-r">0</b><small>${t('of')} ${fmt(cap, 0)} t ${t('cap').toLowerCase()}</small></div>${V.money ? `<div><span class="lab">${t('profit')}</span><b id="w-p" class="${(pr ?? 0) >= 0 ? 'pos' : 'neg'}">0</b><small>${t('afterCost')}</small></div>` : ''}<div><span class="lab">${t('paddyIn')}</span><b id="w-i">0</b><small>${t('kpiFarmers')(farmersN)}</small></div>${o ? `<div><span class="lab">${t('be')}, ${esc(o.s.name)}</span><b>${rp(o.b)}</b><small>${t('paddyNow')} ${rp(S.calc.paddy)}</small></div>` : ''}</div>
<div class="wg"><div>${wsec(t('all'), `<span class="lab">${t('clickRow')}</span>`, 0)}
<div class="scroll"><table><thead><tr><th>${t('mills')}</th><th>${t('riceT')}</th><th class="hm">${t('yield')}</th>${V.money ? `<th class="hm">${t('cost')}</th><th>${t('margin')}</th>` : ''}</tr></thead><tbody>
${sn.map((s) => `<tr data-wmill="${s.id}" tabindex="0"><td><div class="nm">${siloSvg(s)}<div>${esc(s.name)}<div class="s">${state(V.status(s))}</div></div></div></td><td>${tn(s.riceKg)}<span class="mini"><i data-w="${Math.min(100, (s.riceKg / (s.cap * 1000)) * 100)}"></i></span></td><td class="hm">${pct(s.terms.yield)}</td>${V.money ? `<td class="hm">${rp(s.cost)}</td><td class="${s.margin == null ? '' : s.margin >= 0 ? 'pos' : 'neg'}" style="font-weight:500">${sg(s.margin)}</td>` : ''}</tr>`).join('')}
</tbody></table></div>
<div class="e-2" style="margin-top:40px">${V.canSee('buy') || V.money ? `<div>${wsec(t('atGate'), '', 0)}${gateBlock()}</div>` : ''}<div>${wsec(t('weather'), '', 0)}<div data-wx>${weatherBlock()}</div></div></div>
${V.money ? wsec(t('week')) + weekBlock('ww') : ''}
<div class="e-2">${V.money ? `<div>${wsec(t('cal'))}${calBlock()}</div>` : ''}<div>${wsec(t('price30'))}${price30Block()}</div></div>
${sn.length > 1 && V.money ? wsec(t('compare')) + cmpRows() : ''}
${V.canSee('stock') ? wsec(t('stockAll')) + stockBlock(Object.fromEntries(STOCK_ITEMS.map((k) => [k, sn.reduce((a, s) => a + s.stock[k], 0)]))) : ''}</div>
<div>${wsec(t('aTitle'), `<button data-wv="alerts">${t('every')}</button>`, 0)}<div class="alist">${alertRows()}</div>
${wsec(t('today'))}${timelineBlock()}
${owedSummary(true)}
${V.tax && V.money ? wsec(t('tax')) + taxBlock() : ''}
${V.canSee('stock') ? wsec(t('farmers')) + farmerBlock() : ''}</div></div>`;
  roll($('w-r'), tn(rice));
  if (V.money) roll($('w-p'), jt(pr));
  roll($('w-i'), tn(pin));
  anim($('wm'));
}
function wMill() {
  const s = V.snapOf(S.mill);
  if (!s) return wShow('overview');
  const b = millBody(s, true);
  $('wm').innerHTML = `${wBar(s.name)}<div class="wh"><div><h1>${esc(s.name)}</h1><p style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${state(V.status(s))}<span>${fmt(s.cap, 0)} t / ${isId() ? 'hari' : 'day'}</span><span>${t('yield')} ${pct(s.terms.yield)}</span></p></div><div style="display:flex;gap:10px">${M.can(V.roles(s.id), 'money') ? `<button class="pill o" data-cmset="${s.id}">${t('decide')}</button>` : ''}${addKinds(s.id).length ? `<button class="pill y" data-add>${I.plus}${t('add')}</button>` : ''}</div></div>
<div style="border-top:1px solid var(--ink);padding:28px 0 18px">${flowSvg(s)}</div>
<div class="wfig" style="border-top:1px solid var(--line)">${b.figs}</div>
<div class="dg"><div>${b.money}${b.stock}${b.buys}</div><div>${b.quality}${b.machines}</div></div>`;
  anim($('wm'));
}
function wMargin() {
  if (!S.calc) { $('wm').innerHTML = wBar(t('nMargin')) + `<p class="lab">${t('noData')}</p>`; return; }
  const o = calcOut();
  $('wm').innerHTML = `${wBar(t('nMargin'))}<div class="wh"><div><h1>${t('mTitle')}</h1><p>${t('mSub')}</p></div></div>
${V.snaps.length > 1 ? `<div class="seg" role="group">${V.snaps.map((s) => `<button data-cm="${s.id}" aria-pressed="${S.calc.m === s.id}">${esc(s.name)}</button>`).join('')}</div>` : ''}
<div class="calc"><div>${sliders('wc')}<div class="wfig" style="grid-template-columns:1fr 1fr;margin-top:6px"><div><span class="lab">${t('be')}</span><b id="wc-be">${rp(o.b)}</b></div><div><span class="lab">${t('month')}</span><b id="wc-mo" class="${o.month >= 0 ? 'pos' : 'neg'}">${jt(o.month)}</b></div></div></div>
<div class="cres"><span class="lab">${t('margin')}, <span id="wc-m">${esc(o.s.name)}</span></span><div class="verdict big reveal ${o.cls}" id="wc-v">${o.v}</div><div class="g ${o.cls}" id="wc-g">${sg(o.g)} / kg</div><p id="wc-p">${o.p}</p></div></div>`;
}
function wAlerts() { $('wm').innerHTML = `${wBar(t('aTitle'))}<div class="wh"><div><h1>${t('aTitle')}</h1><p>${t('aSub')}</p></div></div><div class="alist" style="max-width:760px;border-top:1px solid var(--ink)">${alertRows()}</div>`; }
function wMore() { $('wm').innerHTML = `${wBar(t('settings'))}<div class="wh"><div><h1>${t('settings')}</h1><p>${esc(S.email)}</p></div></div>${pendingBar()}<div style="max-width:640px">${settingsBody()}</div>`; if (!S.mfa) loadMfa(); }
const WR = { overview: wOverview, mill: wMill, margin: wMargin, alerts: wAlerts, more: wMore, money: wMoney, history: wHistory, books: wBooks, watch: wWatch, legal: wLegal };
function wShow(v) {
  if ((v === 'margin' || v === 'money') && !V.money) v = 'overview';
  if ((v === 'books' && !V.books.length) || (v === 'watch' && !V.watch.length) || (v === 'legal' && !V.legal)) v = 'overview';
  S.wv = v;
  const w = $('wm');
  w.classList.remove('reveal');
  WR[v]();
  void w.offsetWidth;
  w.classList.add('reveal');
  w.scrollTop = 0;
  wSide();
}

// ------------------------------------------------------------ settings

function settingsBody() {
  const owner = M.can(M.rolesFor(S.mine, S.email, S.orgId, null), 'settings');
  const adj = V.mills.filter((m) => M.can(V.roles(m.id), 'adjust'));
  const field = (name, label, value, type = 'text', extra = '') => `<label class="fld"><span>${label}</span><input name="${name}" type="${type}" value="${esc(value ?? '')}" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''} ${extra}></label>`;
  const roleOpts = (sel) => Object.entries(t('roles')).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  const members = (S.data.members || []);
  return `
<div class="set">
${S.orgs.length > 1 ? `<label class="fld"><span>${t('orgPick')}</span><select data-org>${S.orgs.map((o) => `<option value="${o.id}" ${o.id === S.orgId ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>` : `<p class="lab">${esc(S.orgs.find((o) => o.id === S.orgId)?.name || '')}</p>`}
<div class="lang" role="group" aria-label="${t('lang')}" style="margin:14px 0"><button data-lang="id" aria-pressed="${isId()}">Bahasa Indonesia</button><button data-lang="en" aria-pressed="${!isId()}">English</button></div>
</div>
${owner ? V.mills.map((m) => `<form class="set" data-form="mill" data-id="${m.id}"><h2 class="sec">${t('millSet')}: ${esc(m.name)}</h2>
${field('name', t('millName'), m.name, 'text', 'required maxlength="80"')}${field('capacity_t_day', t('capT'), m.capacity_t_day, 'number', 'required min="0.1"')}
${field('milling_cost_per_kg', t('millCost'), m.milling_cost_per_kg, 'number', 'required min="0"')}${field('byproduct_per_kg', t('bypKg'), m.byproduct_per_kg, 'number', 'required min="0"')}
${field('hpp_per_kg', t('hppKg'), m.hpp_per_kg, 'number', 'required min="1"')}${field('het_per_kg', t('hetKg'), m.het_per_kg, 'number', 'required min="1"')}
<div class="two">${field('lat', t('lat'), m.lat, 'number', 'min="-90" max="90"')}${field('lon', t('lon'), m.lon, 'number', 'min="-180" max="180"')}</div><p class="lab">${t('locHint')}</p>
<button class="pill k" type="submit">${t('saveSet')}</button></form>`).join('') : ''}
${owner ? `<form class="set" data-form="addmill"><h2 class="sec">${t('addMill')}</h2>${field('name', t('millName'), '', 'text', 'required maxlength="80"')}${field('capacity_t_day', t('capT'), 50, 'number', 'required min="0.1"')}<button class="pill o" type="submit">${t('create')}</button></form>` : ''}

${adj.length ? `<form class="set" data-form="adjust"><h2 class="sec">${t('stockAdj')}</h2><p class="lab">${t('stockAdjS')}</p>
<label class="fld"><span>${t('mills')}</span><select name="mill_id">${adj.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>
<label class="fld"><span>${isId() ? 'Barang' : 'Item'}</span><select name="item">${STOCK_ITEMS.map((k) => `<option value="${k}">${t('items')[k]}</option>`).join('')}</select></label>
${field('kg', 'kg (+/−)', '', 'number', 'required')}${field('note', t('note'), '', 'text', 'maxlength="120"')}<button class="pill o" type="submit">${t('saveSet')}</button></form>` : ''}
${owner ? `<div class="set"><h2 class="sec">${t('team')}</h2>${members.map((m) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(m.email)}${m.email === S.email ? ` <span class="lab">(${t('you')})</span>` : ''}</div><div class="s">${t('roles')[m.role]} · ${m.mill_id ? esc(V.mills.find((x) => x.id === m.mill_id)?.name || '') : t('allMills')}</div></div>${m.email !== S.email ? `<button class="swap" data-unmember="${m.id}">${t('remove')}</button>` : ''}</div>`).join('')}
<form data-form="member" style="margin-top:14px">${field('email', t('email'), '', 'email', 'required autocomplete="off"')}
<label class="fld"><span>${t('role')}</span><select name="role">${roleOpts('clerk')}</select></label>
<label class="fld"><span>${t('mills')}</span><select name="mill_id"><option value="">${t('allMills')}</option>${V.mills.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>
<p class="lab">${t('inviteHint')}</p><button class="pill o" type="submit">${t('invite')}</button></form></div>` : ''}
${owner ? `<div class="set"><h2 class="sec">${t('backupT')}</h2><p class="lab">${t('backupS')}</p><button class="pill o" data-backup style="width:100%;margin-top:10px">${t('backupBtn')}</button></div>` : ''}
${privacyBlock()}
<div class="set" data-mfa>${mfaBlock()}</div>
<div class="set"><h2 class="sec">${t('helpT')}</h2><div class="alinks" style="justify-content:flex-start"><a class="swap" href="panduan.html" target="_blank" rel="noopener">${t('guideL')}</a><a class="swap" href="privasi.html" target="_blank" rel="noopener">${t('privacyL')}</a></div></div>
<div class="set"><button class="pill o" data-new-org style="width:100%;margin-top:20px">${t('setupT')}: ${t('company').toLowerCase()}</button><button class="pill o" data-signout style="width:100%;margin-top:10px">${t('signOut')}</button></div>`;
}
// Personal details of farmers and buyers (UU PDP): owners and managers can erase a phone number or village.
function privacyBlock() {
  const ok = V.canSee('adjust');
  if (!ok) return '';
  const people = [...S.data.farmers.map((p) => ['farmers', p]), ...(S.data.buyers || []).map((p) => ['buyers', p])].filter(([, p]) => p.phone || p.village);
  return `<div class="set"><h2 class="sec">${t('pdpT')}</h2><p class="lab">${t('pdpS')}</p>${people.length ? people.map(([tb, p]) => `<div class="row"><div class="main"><div class="t" style="font-size:16px">${esc(p.name)}</div><div class="s">${[p.phone, p.village].filter(Boolean).map(esc).join(' · ')}</div></div><button class="swap" data-unpd="${tb}:${p.id}">${t('pdpErase')}</button></div>`).join('') : `<p class="lab">${t('pdpNone')}</p>`}</div>`;
}
// 2-step login: a 6-digit code from an authenticator app, on top of the password.
function mfaBlock() {
  const m = S.mfa;
  const head = `<h2 class="sec">${t('mfaT')}</h2>`;
  if (!m) return `${head}<p class="lab">…</p>`;
  if (m.on) return `${head}<p class="lab"><b class="pos">${t('mfaOn')}</b> ${t('mfaOnS')}</p><button class="pill o" data-mfaoff="${esc(m.on.id)}" style="margin-top:10px">${t('mfaOffBtn')}</button>`;
  if (m.enroll) return `${head}<p class="lab">${t('mfaScan')}</p><img class="qr" alt="QR" src="${esc(m.enroll.qr)}" width="180" height="180"><p class="lab">${t('mfaKey')} <code class="sec-key">${esc(m.enroll.secret)}</code></p>
<form data-form="mfaon"><label class="fld"><span>${t('mfaCode')}</span><input name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"></label><button class="pill k" type="submit">${t('mfaConfirm')}</button> <button class="swap" type="button" data-mfacancel>${t('cancel')}</button></form>`;
  return `${head}<p class="lab">${t('mfaS')}</p><button class="pill o" data-mfastart style="margin-top:10px">${t('mfaStart')}</button>`;
}
async function loadMfa() {
  try {
    const { data, error } = await db.sb.auth.mfa.listFactors();
    if (error) throw error;
    S.mfa = { on: (data.totp || []).find((f) => f.status === 'verified') || null, enroll: S.mfa?.enroll || null };
  } catch { S.mfa = S.mfa || null; }
  document.querySelectorAll('[data-mfa]').forEach((e) => { if (!e.querySelector('form') || !e.contains(document.activeElement)) e.innerHTML = mfaBlock(); });
}
async function mfaStart() {
  try {
    // An earlier setup that was never finished blocks a new one, so clear those first.
    const { data: f } = await db.sb.auth.mfa.listFactors();
    for (const x of (f?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) await db.sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await db.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Giling ${Date.now().toString(36)}` });
    if (error) throw error;
    S.mfa = { on: null, enroll: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
  } catch (e) { toast(errMsg(e)); }
  document.querySelectorAll('[data-mfa]').forEach((e) => { e.innerHTML = mfaBlock(); });
}

/** Until the server answers: an amount above the limit, from someone other than the owner, waits for the owner. */
const waitsFor = (amt) => (V.limit && !V.owner && amt > V.limit ? { approved_at: null } : {});
async function onForm(f) {
  const kind = f.dataset.form, v = Object.fromEntries(new FormData(f).entries());
  const num = (x) => (x === '' || x == null ? null : Number(x));
  if (kind === 'mfaon' || kind === 'mfa') return onCode(f, kind);
  try {
    if (kind === 'mill') {
      await db.update('mills', { id: f.dataset.id }, { name: v.name.trim(), capacity_t_day: num(v.capacity_t_day), milling_cost_per_kg: Math.round(num(v.milling_cost_per_kg)), byproduct_per_kg: Math.round(num(v.byproduct_per_kg)), hpp_per_kg: Math.round(num(v.hpp_per_kg)), het_per_kg: Math.round(num(v.het_per_kg)), lat: num(v.lat), lon: num(v.lon) });
      S.calc = null;
    } else if (kind === 'newmill') {
      const name = v.name.trim(), cap = num(v.capacity_t_day);
      if (!name) throw { code: 'P0001', message: t('nameNeeded') };
      if (!(cap > 0)) throw { code: 'P0001', message: t('mustPos') };
      if (V.mills.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) throw { code: 'P0001', message: t('millSame') };
      const from = V.mills[0], copy = v.copy === 'on' && from;
      const keep = copy ? { milling_cost_per_kg: from.milling_cost_per_kg, byproduct_per_kg: from.byproduct_per_kg, hpp_per_kg: from.hpp_per_kg, het_per_kg: from.het_per_kg, need_photo: !!from.need_photo } : {};
      const [m] = await db.insert('mills', { org_id: S.orgId, name, capacity_t_day: cap, ...keep });
      if (copy) {
        const mach = (S.data.machines || []).filter((x) => x.mill_id === from.id && !x.deleted_at);
        for (const x of mach) await db.insert('machines', { mill_id: m.id, name: x.name, service_every_days: x.service_every_days });
      }
      Fx.kind = ''; sheet(false);
      dirty.clear();
      toast(t('millAdded')(name));
      await refresh({ force: true });
      S.mill = m.id;
      if (mode === 'phone') pShow('mill', 'in-push'); else wShow('mill');
      return;
    } else if (kind === 'addmill') {
      await db.insert('mills', { org_id: S.orgId, name: v.name.trim(), capacity_t_day: num(v.capacity_t_day) });
    } else if (kind === 'tax') {
      const whole = (x) => { const k = Math.round(num(x)); if (!(k >= 0)) throw { code: 'P0001', message: t('badValue') }; return k; };
      const reg = v.registered_on || null;
      if (reg && !(reg >= '1950-01-01' && reg <= today())) throw { code: 'P0001', message: t('badValue') };
      await db.update('tax_settings', { org_id: S.orgId }, {
        entity: v.entity, regime: v.regime, registered_on: reg, prior_year: Number(today().slice(0, 4)), prior_turnover_rp: whole(v.prior_turnover_rp),
        pph25_monthly: whole(v.pph25_monthly), pph21_monthly: whole(v.pph21_monthly), pph23_monthly: whole(v.pph23_monthly), updated_at: new Date().toISOString(),
      });
    } else if (kind === 'permit') {
      const name = v.name.trim();
      if (!name) throw { code: 'P0001', message: t('nameNeeded') };
      const from = v.issued_on || null, until = v.expires_on || null;
      if (from && until && until < from) throw { code: 'P0001', message: t('permitDates') };
      const renew = f.dataset.renew || null;
      db.queue(S.orgId, 'permits', { org_id: S.orgId, mill_id: v.mill_id || null, kind: v.kind, name, number: v.number.trim() || null, issued_on: from, expires_on: until, note: v.note.trim() || null });
      Fx.kind = ''; sheet(false);
      await sendOutbox();
      if (renew) { try { await db.update('permits', { id: renew }, { deleted_at: new Date().toISOString() }); } catch (e) { toast(errMsg(e)); } }
      dirty.clear();
      toast(renew ? t('permitRenewed') : t('permitSaved'));
      await refresh({ force: true });
      return;
    } else if (kind === 'adjust') {
      if (!num(v.kg)) throw { code: 'P0001', message: t('mustPos') };
      db.queue(S.orgId, 'stock_adjustments', { mill_id: v.mill_id, item: v.item, kg: num(v.kg), note: v.note || null });
      await sendOutbox();
    } else if (kind === 'repay') {
      const fid = f.dataset.fid, left = V.advLeft.get(fid)?.left || 0, amt = Math.round(num(v.amount_rp));
      if (!(amt > 0) || amt > left) throw { code: 'P0001', message: t('repayBad') };
      db.queue(S.orgId, 'advances', { org_id: S.orgId, farmer_id: fid, kind: 'repay', amount_rp: amt, given_on: today() });
      S.repayFor = null;
      dirty.clear();
      document.activeElement?.blur?.();
      await sendOutbox();
    } else if (kind === 'expense') {
      if (!(num(v.amount_rp) > 0)) throw { code: 'P0001', message: t('mustPos') };
      if (v.spent_on > today()) throw { code: 'P0001', message: t('noFuture') };
      db.queue(S.orgId, 'expenses', { mill_id: v.mill_id, kind: v.kind, amount_rp: Math.round(num(v.amount_rp)), spent_on: v.spent_on, note: v.note.trim() || null }, waitsFor(num(v.amount_rp)));
      await sendOutbox();
    } else if (kind === 'advance') {
      if (!(num(v.amount_rp) > 0)) throw { code: 'P0001', message: t('mustPos') };
      if (v.given_on > today()) throw { code: 'P0001', message: t('noFuture') };
      const name = v.farmer.trim();
      if (!name) throw { code: 'P0001', message: t('nameNeeded') };
      const found = S.data.farmers.find((f) => f.name.toLowerCase() === name.toLowerCase());
      const fid = found ? found.id : db.queue(S.orgId, 'farmers', { org_id: S.orgId, name });
      db.queue(S.orgId, 'advances', { org_id: S.orgId, farmer_id: fid, mill_id: v.mill_id || null, kind: 'give', amount_rp: Math.round(num(v.amount_rp)), given_on: v.given_on, note: v.note.trim() || null }, waitsFor(num(v.amount_rp)));
      if (V.limit && !V.owner && num(v.amount_rp) > V.limit) toast(t('okSent'));
      await sendOutbox();
    } else if (kind === 'order') {
      if (!(num(v.kg) > 0)) throw { code: 'P0001', message: t('mustPos') };
      const name = v.buyer.trim();
      if (!name) throw { code: 'P0001', message: t('nameNeeded') };
      const found = (S.data.buyers || []).find((b) => b.name.toLowerCase() === name.toLowerCase());
      const bid = found ? found.id : db.queue(S.orgId, 'buyers', { org_id: S.orgId, name });
      db.queue(S.orgId, 'orders', { mill_id: v.mill_id, buyer_id: bid, item: v.item, kg: num(v.kg), price_per_kg: v.price_per_kg ? Math.round(num(v.price_per_kg)) : null, due_on: v.due_on || null, note: v.note.trim() || null });
      await sendOutbox();
    } else if (kind === 'rules') {
      const lim = v.limit === '' ? null : Math.round(Number(v.limit));
      if (lim != null && !(lim > 0)) throw { code: 'P0001', message: t('mustPos') };
      await db.update('organizations', { id: S.orgId }, { approve_over_rp: lim });
      const o = S.orgs.find((x) => x.id === S.orgId);
      if (o) o.approve_over_rp = lim;
      Vkey = null;
    } else if (kind === 'cash') {
      const amt = Math.round(Number(v.counted_rp));
      if (!(amt >= 0) || v.counted_rp === '') throw { code: 'P0001', message: t('badValue') };
      db.queue(S.orgId, 'cash_counts', { mill_id: v.mill_id, counted_rp: amt, note: v.note.trim() || null }, { created_by: S.session?.user?.id || null });
      dirty.clear();
      document.activeElement?.blur?.();
      await sendOutbox();
    } else if (kind === 'member') {
      await db.insert('memberships', { org_id: S.orgId, email: v.email.trim().toLowerCase(), role: v.role, mill_id: v.role === 'owner' ? null : v.mill_id || null });
    }
    toast(t('setSaved'));
    dirty.clear();
    await refresh({ force: true });
  } catch (e) { toast(errMsg(e)); }
}

async function onCode(f, kind) {
  const code = String(new FormData(f).get('code') || '').replace(/\D/g, '');
  const err = f.querySelector('.ferr');
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    let factorId = S.mfa?.enroll?.id;
    if (kind === 'mfa') {
      const { data } = await db.sb.auth.mfa.listFactors();
      factorId = (data?.totp || []).find((x) => x.status === 'verified')?.id;
    }
    const { error } = await db.sb.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) throw error;
    if (kind === 'mfaon') {
      S.mfa = { on: { id: factorId }, enroll: null };
      dirty.delete(f);
      toast(t('mfaDone'));
      document.querySelectorAll('[data-mfa]').forEach((e) => { e.innerHTML = mfaBlock(); });
    } else {
      S.needCode = false;
      const { data: s2 } = await db.sb.auth.getSession();
      onSession(s2.session);
    }
  } catch (e) {
    const msg = db.isNetErr(e) ? t('needSignal') : /invalid|expired|code/i.test(e.message || '') ? t('mfaWrong') : errMsg(e);
    if (err) err.textContent = msg; else toast(msg);
    btn.disabled = false;
  }
}

// ------------------------------------------------------------ add-a-record sheet

const addKinds = (millId) => {
  const ok = (w) => V.mills.some((m) => (!millId || m.id === millId) && M.can(V.roles(m.id), w));
  return [['truck', 'buy'], ['buy', 'buy'], ['mill', 'mill'], ['sell', 'sell']].filter(([, w]) => ok(w)).map(([k]) => k);
};
const sh = () => $(mode === 'phone' ? 'p-sheet' : 'w-sheet');
function sheet(on) {
  ['p', 'w'].forEach((p) => { $(p + '-sheet').classList.toggle('on', on && p === mode[0]); $(p + '-scrim').classList.toggle('on', on && p === mode[0]); });
  document.querySelectorAll('[data-add].add').forEach((b) => b.classList.toggle('open', on));
  if (on) setTimeout(() => sh().querySelector('button,input')?.focus({ preventScroll: true }), 350);
}
const FL = { truck: 1, buy: 5, mill: 4, sell: 4 };
const Fx = { kind: '', step: 0 };
const SLB = () => (isId()
  ? { truck: ['Truk'], buy: ['Petani', 'Berat', 'Kadar air', 'Harga', 'Cek'], mill: ['Petani', 'Gabah', 'Beras', 'Cek'], sell: ['Pembeli', 'Berat', 'Harga', 'Cek'] }
  : { truck: ['Truck'], buy: ['Farmer', 'Weight', 'Moisture', 'Price', 'Check'], mill: ['Farmer', 'Paddy', 'Rice', 'Check'], sell: ['Buyer', 'Weight', 'Price', 'Check'] });
function stepper(k, of) {
  const lb = SLB()[Fx.kind] || [];
  if (of < 2) return '<span style="flex:1"></span>';
  return `<div class="stp" style="--f:${(k - 1) / (of - 1)}" aria-label="${t('step')} ${k} / ${of}">${lb.map((l, i) => `<span class="${i + 1 < k ? 'dn' : i + 1 === k ? 'cu' : ''}"><i>${i + 1 < k ? I.ok : i + 1}</i><em>${l}</em></span>`).join('')}</div>`;
}
const stepHead = (k, of) => `<div class="grab"></div><div class="shd"><button data-sback aria-label="${isId() ? 'Kembali' : 'Back'}">${I.back}</button>${stepper(k, of)}<button data-close aria-label="${t('close')}">${I.x}</button></div>`;
const keypad = (dec) => `<div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', dec ? ',' : '00', '0', '⌫'].map((k) => `<button data-key="${k}" aria-label="${k === '⌫' ? (isId() ? 'Hapus' : 'Delete') : k}">${k}</button>`).join('')}</div>`;
const num = (s) => parseFloat(String(s ?? '').replace(',', '.')) || 0;
const showNum = (s, pctMode) => (s ? (pctMode ? s : fmt(num(s))) : '0');

/** The sheet for adding a mill: name, size, and the first mill's settings and machines to start from. */
function millSheet() {
  Fx.kind = 'newmill';
  const from = V.mills[0];
  const mach = (S.data.machines || []).filter((m) => m.mill_id === from?.id && !m.deleted_at);
  sh().innerHTML = `<div class="grab"></div><div class="shd" style="justify-content:space-between"><h2 style="padding-left:10px">${t('addMill')}</h2><button data-close aria-label="${t('close')}">${I.x}</button></div>
<form class="set" data-form="newmill" style="border:0;padding-top:4px">${fieldB('name', t('millName'), 'required maxlength="80" autocomplete="off"')}<label class="fld"><span>${t('capT')}</span><input name="capacity_t_day" type="number" inputmode="decimal" step="any" min="0.1" max="100000" required value="${esc(from?.capacity_t_day ?? 50)}"></label>
${from ? `<label class="choice" style="cursor:pointer"><input type="checkbox" name="copy" checked style="width:22px;height:22px;accent-color:var(--ink)"><span style="flex:1">${t('copyFrom')(esc(from.name))}<small>${t('copyWhat')(mach.length)}</small></span></label>` : ''}
<p class="lab" style="margin:12px 0">${t('addMillHint')}</p><button class="pill y" style="width:100%" type="submit">${I.plus}${t('addMill')}</button></form>`;
  sheet(true);
  setTimeout(() => sh().querySelector('input[name=name]')?.focus(), 250);
}
const addMillBtn = (web) => (V.owner ? (web ? `<button class="nv" data-newmill>${I.plus}${t('addMill')}</button>` : `<button class="row addm" data-newmill><span class="plusc">${I.plus}</span><div class="main"><div class="t">${t('addMill')}</div><div class="s">${t('addMillS')}</div></div>${I.chev}</button>`) : '');
function menu() {
  Fx.kind = '';
  const opts = [['truck', 'truck', t('aTruck'), t('aTruckS')], ['buy', 'scale', t('aBuy'), t('aBuyS')], ['mill', 'gear', t('aMill'), t('aMillS')], ['sell', 'sack', t('aSell'), t('aSellS')]].filter((o) => addKinds().includes(o[0]));
  sh().innerHTML = `<div class="grab"></div><div class="shd" style="justify-content:space-between"><h2 style="padding-left:10px">${t('addT')}</h2><button data-close aria-label="${t('close')}">${I.x}</button></div>${opts.map((o) => `<button class="choice" data-flow="${o[0]}"><span>${I[o[1]]}</span><span style="flex:1"><b style="font-weight:500">${o[2]}</b><small>${o[3]}</small></span>${I.chev}</button>`).join('')}`;
  sheet(true);
}
const WHAT = { truck: 'buy', buy: 'buy', mill: 'mill', sell: 'sell' };
/** How much of a purchase goes to pay off the farmer's advance: what was typed, or all it can. */
function advTake(left, tot) {
  const raw = Fx.extra.advance;
  const want = raw == null || raw === '' ? left : Math.round(num(raw));
  return Math.max(0, Math.min(left, tot, Number.isFinite(want) ? want : 0));
}
/** Open orders of the buyer and item being sold, at this mill. */
const openOrdersFor = (millId) => (Fx.who ? V.orders.filter((o) => !o.done && o.mill_id === millId && o.buyer_id === Fx.who && o.item === Fx.item) : []);
const orderLabel = (o) => `${o.due_on ? dateShort(String(o.due_on).slice(0, 10)) + ' · ' : ''}${fmt(o.leftKg)} kg ${isId() ? 'lagi' : 'left'}`;
function startFlow(kind, extra = {}) {
  const mills = V.mills.filter((m) => M.can(V.roles(m.id), WHAT[kind]));
  const millId = mills.some((m) => m.id === S.mill) ? S.mill : mills[0]?.id;
  const s = V.snapOf(millId);
  const lastPrice = (rows) => [...rows].filter((r) => r.mill_id === millId).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]?.price_per_kg;
  Object.assign(Fx, {
    kind, step: 1, mill: millId, who: null, whoName: '', item: 'rice', gate: null, plate: '', a: '', b: '',
    c: kind === 'buy' ? String(lastPrice(S.data.buys) || Math.round(s?.terms.paddy || 7500)) : kind === 'sell' ? String(lastPrice(S.data.sales.filter((r) => (r.item || 'rice') === 'rice')) || Math.round(s?.terms.sell || 12900)) : '',
    extra: { deduction: '', broken: '', bran: '', husk: '', head: '', advance: null }, err: '', phone: '', order: undefined, photo: '', photoBusy: false,
    ...extra,
  });
  if (kind === 'sell') Fx.b = Fx.c;
  flow();
  sheet(true);
}
function peoplePicker(list, kind) {
  const q = Fx.whoName.trim().toLowerCase();
  const shown = list.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 6);
  const exact = list.find((p) => p.name.toLowerCase() === q);
  return `<label class="fld"><span>${t('typeName')}</span><input data-who-input value="${esc(Fx.whoName)}" autocomplete="off" maxlength="80"></label>
<div style="margin:4px 0 14px">${kind === 'mill' ? `<button class="choice" data-fw="" aria-pressed="${!Fx.who && !Fx.whoName}"><span class="rad"></span><span style="flex:1">${t('mixed')}</span></button>` : ''}${shown.map((p) => `<button class="choice" data-fw="${p.id}" aria-pressed="${Fx.who === p.id}"><span class="rad"></span><span style="flex:1">${esc(p.name)}${p.village ? `<small>${esc(p.village)}</small>` : ''}</span></button>`).join('')}${q && !exact ? `<button class="choice" data-fwnew aria-pressed="${!Fx.who && !!Fx.whoName}"><span class="rad"></span><span style="flex:1">${esc(Fx.whoName.trim())}<small>${t('newPerson')}</small></span></button>` : ''}</div>
${q && !exact && kind !== 'mill' ? `<label class="fld sm"><span>${t('phoneL')} <i>(${t('optional')})</i></span><input data-phone value="${esc(Fx.phone)}" inputmode="tel" autocomplete="off" maxlength="20"><small class="lab" style="display:block;margin-top:4px">${t('phoneHint')}</small></label>` : ''}`;
}
/** The scale photo on the last step of a purchase: required when the mill asks for it. */
function photoPick(s) {
  const need = !!V.mills.find((m) => m.id === s.id)?.need_photo;
  const label = Fx.photoBusy ? t('loading') : Fx.photo ? t('photoAgain') : t('photoTake');
  return `<div class="pp ${Fx.photo ? 'has' : ''}">${Fx.photo ? `<img src="${Fx.photo}" alt="${t('photoBtn')}">` : ''}<label class="pill ${Fx.photo ? 'o' : need ? 'k' : 'o'}" style="width:100%">${I.camera}${label}${need && !Fx.photo ? ` <span class="lab" style="color:inherit;opacity:.7">· ${t('photoMust')}</span>` : ''}<input data-photoin type="file" accept="image/*" capture="environment" hidden></label></div>`;
}
function flow() {
  const k = Fx.kind, n = Fx.step, of = FL[k], s = V.snapOf(Fx.mill), e = sh();
  if (!s) { sheet(false); return; }
  const mills = V.mills.filter((m) => M.can(V.roles(m.id), WHAT[k]));
  let h = stepHead(n, of);
  const err = Fx.err ? `<p class="ferr" role="alert">${esc(Fx.err)}</p>` : '';
  Fx.err = '';
  const millPick = mills.length > 1 ? `<h2>${t('which')}</h2><div style="margin:8px 0 18px">${mills.map((m) => { const sx = V.snapOf(m.id); return `<button class="choice" data-fm="${m.id}" aria-pressed="${Fx.mill === m.id}"><span class="rad"></span><span style="flex:1">${esc(m.name)}<small>${k === 'sell' ? `${tn(sx.stock.rice)} ${isId() ? 'beras di gudang' : 'rice in stock'}` : `${tn(sx.paddyInKg)} ${isId() ? 'masuk hari ini' : 'in today'}`}</small></span></button>`; }).join('')}</div>` : '';
  if (k === 'truck') {
    h += `<h2>${t('aTruck')}</h2>${millPick}<label class="fld"><span>${t('plate')}</span><input data-plate value="${esc(Fx.plate)}" autocomplete="off" maxlength="20" style="text-transform:uppercase"></label><h2 style="margin-top:10px">${t('who')} <span class="lab">(${t('optional')})</span></h2>${peoplePicker(S.data.farmers, 'truck')}${err}<button class="pill y" style="width:100%" data-save>${t('save')}</button>`;
  } else if (n === 1) {
    const gate = k === 'buy' ? V.gate.filter((v) => v.mill_id === Fx.mill && !v._pending) : [];
    h += `${millPick}${gate.length ? `<h2>${t('fromTruck')}</h2><div style="margin:8px 0 18px">${gate.map((v) => `<button class="choice" data-fgate="${v.id}" aria-pressed="${Fx.gate === v.id}"><span class="rad"></span><span style="flex:1">${esc(v.plate)}<small>${esc(S.data.farmers.find((f) => f.id === v.farmer_id)?.name || '')} · ${v.waitMin} ${isId() ? 'menit' : 'min'}</small></span></button>`).join('')}</div>` : ''}
<h2>${k === 'sell' ? t('toWho') : t('who')}</h2>${peoplePicker(k === 'sell' ? S.data.buyers : S.data.farmers, k)}
${k === 'sell' ? `<h2>${t('whatItem')}</h2><div class="seg" role="group" style="margin:6px 0 18px">${['rice', 'broken', 'bran', 'husk'].map((i) => `<button data-fitem="${i}" aria-pressed="${Fx.item === i}">${t('items')[i]}</button>`).join('')}</div>` : ''}${err}
<button class="pill k" style="width:100%" data-nx>${t('next')}</button>`;
  } else if (n < of) {
    const key = { buy: ['a', 'b', 'c'], mill: ['a', 'b'], sell: ['a', 'b'] }[k][n - 2];
    const q = { buy: [t('weight'), t('moistQ'), t('priceQ')], mill: [t('paddyKg'), t('riceKg')], sell: [t('weight'), t('priceQ')] }[k][n - 2];
    const u = k === 'buy' && n === 3 ? '%' : (k === 'buy' && n === 4) || (k === 'sell' && n === 3) ? 'Rp/kg' : 'kg';
    const val = Fx[key];
    let hint = '';
    if (k === 'mill' && n === 3) {
      const y = num(Fx.a) ? (num(Fx.b) / num(Fx.a)) * 100 : 0, usual = s.terms.yield;
      hint = `<p class="lab" style="margin:-4px 0 14px;font-size:15px">${t('yield')} <b class="${usual == null || y >= usual - 0.5 ? 'pos' : 'neg'}" style="font-weight:500">${pct(y)}</b>${usual != null ? ` · ${t('usually')} ${pct(usual)}` : ''}</p>`;
    }
    if (k === 'sell' && n === 2) hint = `<p class="lab" style="margin:-4px 0 14px;font-size:15px">${t('stock')}: ${tn(s.stock[Fx.item])}</p>`;
    h += `<h2>${q}</h2><div class="readout"><b id="ro">${showNum(val, u === '%')}</b><span>${u}</span></div>${keypad(u === '%')}${hint}${err}
<button class="pill k" style="width:100%" data-nx ${num(val) > 0 ? '' : 'disabled'}>${t('next')}</button>`;
  } else {
    const who = esc(Fx.who ? (k === 'sell' ? S.data.buyers : S.data.farmers).find((p) => p.id === Fx.who)?.name : Fx.whoName.trim() || (k === 'mill' ? t('mixed') : ''));
    const row = (a, b, cls = '') => `<div><span>${a}</span><b style="font-weight:500" class="${cls}">${b}</b></div>`;
    const inp = (name, label) => `<label class="fld sm"><span>${label} <i>(${t('optional')})</i></span><input data-extra="${name}" value="${esc(Fx.extra[name])}" inputmode="decimal" autocomplete="off"></label>`;
    h += `<h2>${t('check')}</h2><div class="review" style="margin:10px 0 18px">${row(t('mills'), esc(s.name))}`;
    if (k === 'buy') {
      const w = num(Fx.a), ded = num(Fx.extra.deduction), pr = num(Fx.c), tot = Math.round((w - ded) * pr);
      const left = Fx.who ? V.advLeft.get(Fx.who)?.left || 0 : 0, take = advTake(left, tot);
      h += `${row(t('farmer'), who)}${row(t('weightL'), fmt(w) + ' kg')}${ded ? row(t('deduction'), '−' + fmt(ded) + ' kg') : ''}${row(isId() ? 'Kadar air' : 'Moisture', Fx.b + '%')}${row(t('price'), rp(pr) + ' / kg')}<div><span>${t('total')}</span><b class="tot">${rp(tot)}</b></div>${left > 0 ? `${row(t('advLeftL'), rp(left))}${row(t('advTake'), '−' + rp(take))}<div><span>${t('toPay')}</span><b class="tot">${rp(tot - take)}</b></div>` : ''}</div>${inp('deduction', t('deduction'))}${left > 0 ? `<label class="fld sm"><span>${t('advTake')} (Rp)</span><input data-extra="advance" value="${esc(Fx.extra.advance ?? String(take))}" inputmode="numeric" autocomplete="off"></label>` : ''}${photoPick(s)}`;
    } else if (k === 'mill') {
      const pa = num(Fx.a), ri = num(Fx.b), y = pa ? (ri / pa) * 100 : 0, usual = s.terms.yield, ok = usual == null || y >= usual - 0.5;
      h += `${row(t('farmer'), who)}${row(t('paddyKg'), fmt(pa) + ' kg')}${row(t('riceKg'), fmt(ri) + ' kg')}<div><span>${t('yield')}</span><b class="tot ${ok ? 'pos' : 'neg'}">${pct(y)}</b></div>${usual != null ? row(t('against'), (y - usual >= 0 ? '+' : '') + fmt(y - usual, 1) + ' ' + t('points'), ok ? 'pos' : 'neg') : ''}</div>
<div class="two">${inp('broken', t('broken'))}${inp('bran', t('bran'))}</div><div class="two">${inp('husk', t('husk'))}${inp('head', t('headRice'))}</div>`;
    } else {
      const w = num(Fx.a), pr = num(Fx.b), cost = s.cost, ep = Fx.item === 'rice' && cost != null ? w * (pr - cost + s.terms.byp) : null;
      const ords = openOrdersFor(s.id);
      if (Fx.order === undefined) Fx.order = ords[0]?.id || '';
      h += `${row(t('buyer'), who)}${row(isId() ? 'Barang' : 'Item', t('items')[Fx.item])}${row(t('weightL'), fmt(w) + ' kg')}${row(t('price'), rp(pr) + ' / kg')}<div><span>${t('total')}</span><b class="tot">${rp(w * pr)}</b></div>${ep != null && M.can(V.roles(s.id), 'money') ? row(t('estP'), jt(ep), ep >= 0 ? 'pos' : 'neg') : ''}</div>
${ords.length ? `<label class="fld sm"><span>${t('forOrder')}</span><select data-forder><option value="">${t('noOrder')}</option>${ords.map((o) => `<option value="${o.id}" ${Fx.order === o.id ? 'selected' : ''}>${esc(orderLabel(o))}</option>`).join('')}</select></label>` : ''}`;
    }
    h += `${err}<button class="pill y" style="width:100%" data-save>${t('save')}</button>`;
  }
  e.innerHTML = h;
}
/** Checks a step before moving on. Returns an error message or ''. */
function checkStep() {
  const k = Fx.kind, n = Fx.step, s = V.snapOf(Fx.mill);
  if (n === 1 && k !== 'mill' && !Fx.who && !Fx.whoName.trim()) return t('nameNeeded');
  if (k === 'buy' && n === 2 && num(Fx.a) > 100000) return t('tooBig');
  if (k === 'buy' && n === 3 && (num(Fx.b) <= 0 || num(Fx.b) > 40)) return isId() ? 'Kadar air harus antara 0 dan 40%.' : 'Moisture must be between 0 and 40%.';
  if (k === 'mill' && n === 3 && num(Fx.b) > num(Fx.a)) return t('riceMore');
  if (k === 'sell' && n === 2 && num(Fx.a) > Math.max(0, s.stock[Fx.item]) + 0.05) return t('stockLow');
  if (k === 'buy' && n === 4 && num(Fx.c) > 100000) return t('tooBig');
  if (k === 'sell' && n === 3 && num(Fx.b) > 100000) return t('tooBig');
  if ((k === 'mill' || k === 'sell') && n === 2 && num(Fx.a) > 200000) return t('tooBig');
  return '';
}
/** Makes the farmer or buyer row first when the name is new. Returns its id. */
function personId(kind) {
  if (Fx.who) return Fx.who;
  const name = Fx.whoName.trim();
  if (!name) return null;
  const table = kind === 'sell' ? 'buyers' : 'farmers';
  const found = S.data[table].find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  return db.queue(S.orgId, table, { org_id: S.orgId, name, phone: Fx.phone.trim() || null });
}
async function saveFlow() {
  const k = Fx.kind, s = V.snapOf(Fx.mill);
  let msg = '', receipt = null;
  if (k === 'truck') {
    const plate = Fx.plate.trim().toUpperCase();
    if (!plate) { Fx.err = t('plateNeeded'); return flow(); }
    const fid = personId('truck');
    db.queue(S.orgId, 'gate_visits', { mill_id: s.id, plate, farmer_id: fid, arrived_at: new Date().toISOString() }, {});
    msg = t('savedMsg').truck({ plate, mill: s.name }, F);
  } else if (k === 'buy') {
    const ded = num(Fx.extra.deduction), w = num(Fx.a);
    if (ded < 0 || ded >= w) { Fx.err = isId() ? 'Potongan harus kurang dari berat.' : 'The deduction must be less than the weight.'; return flow(); }
    const fid = personId('buy');
    const name = Fx.who ? S.data.farmers.find((f) => f.id === Fx.who)?.name : Fx.whoName.trim();
    const tot = Math.round((w - ded) * num(Fx.c));
    const left = Fx.who ? V.advLeft.get(Fx.who)?.left || 0 : 0;
    const raw = Fx.extra.advance;
    if (left > 0 && raw != null && raw !== '' && !(num(raw) >= 0)) { Fx.err = t('badValue'); return flow(); }
    const take = advTake(left, tot);
    if (Fx.photoBusy) { Fx.err = t('loading'); return flow(); }
    if (!Fx.photo && V.mills.find((m) => m.id === s.id)?.need_photo) { Fx.err = t('photoNeed'); return flow(); }
    const pid = uuid();
    const path = Fx.photo ? `${s.id}/${pid}.jpg` : null;
    const row = { id: pid, mill_id: s.id, farmer_id: fid, gate_visit_id: Fx.gate, gross_kg: w, moisture_pct: num(Fx.b), deduction_kg: ded, price_per_kg: Math.round(num(Fx.c)), advance_rp: take, ...(path ? { photo: path } : {}) };
    const id = db.queue(S.orgId, 'paddy_purchases', row, { net_kg: w - ded, total_rp: tot, created_by: S.session?.user?.id || null }, path ? { photo: { path, data: Fx.photo } } : {});
    Fx.photo = '';
    receipt = ['buy', { ...row, id, paid: false, created_at: new Date().toISOString() }];
    if (Fx.gate) db.store.set('giling:gatedone', [...db.store.get('giling:gatedone', []), Fx.gate]);
    msg = t('savedMsg').buy({ kg: w - ded, who: name, mill: s.name }, F);
  } else if (k === 'mill') {
    const pa = num(Fx.a), ri = num(Fx.b), x = Fx.extra;
    const by = { broken_kg: num(x.broken), bran_kg: num(x.bran), husk_kg: num(x.husk) };
    if (ri + by.broken_kg + by.bran_kg + by.husk_kg > pa) { Fx.err = isId() ? 'Beras, menir, dedak dan sekam tidak boleh lebih dari gabah.' : 'Rice, broken, bran and husk cannot add up to more than the paddy.'; return flow(); }
    if (x.head !== '' && (num(x.head) < 0 || num(x.head) > 100)) { Fx.err = isId() ? 'Beras kepala antara 0 dan 100%.' : 'Head rice must be between 0 and 100%.'; return flow(); }
    const fid = Fx.who || (Fx.whoName.trim() ? personId('mill') : null);
    db.queue(S.orgId, 'milling_runs', { mill_id: s.id, farmer_id: fid, paddy_kg: pa, rice_kg: ri, ...by, head_rice_pct: x.head === '' ? null : num(x.head) });
    msg = t('savedMsg').mill({ kg: ri, y: (ri / pa) * 100, mill: s.name }, F);
  } else if (k === 'sell') {
    const bid = personId('sell');
    const name = Fx.who ? S.data.buyers.find((b) => b.id === Fx.who)?.name : Fx.whoName.trim();
    const ord = Fx.order && openOrdersFor(s.id).some((o) => o.id === Fx.order) ? Fx.order : null;
    const row = { mill_id: s.id, buyer_id: bid, item: Fx.item, kg: num(Fx.a), price_per_kg: Math.round(num(Fx.b)), order_id: ord };
    const id = db.queue(S.orgId, 'sales', row);
    receipt = ['sell', { ...row, id, paid: false, created_at: new Date().toISOString() }];
    msg = t('savedMsg').sell({ kg: num(Fx.a), who: name, mill: s.name }, F);
  }
  sh().innerHTML = `<div class="grab"></div><div class="okc"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="38"/><path d="M26 43l11 11 21-23"/></svg><h2>${t('saved')}</h2><p>${esc(msg)}</p>${receipt ? '<div data-receipt></div>' : ''}<button class="pill o" style="width:100%" data-close>${t('close')}</button></div>`;
  S.data = db.withPending(S.raw, S.orgId);
  if (receipt) { lastReceipt = receipt; derive(); const el = sh().querySelector('[data-receipt]'); if (el) el.innerHTML = waBtn(receipt[0], receipt[1], t('sendWa')) + printBtn(receipt[0], receipt[1], t('printR')); }
  S.shownSig = null;
  rerender();
  await sendOutbox();
}

// ------------------------------------------------------------ loading and saving

const pendSig = () => db.outbox().map((x) => x.row.id).join() + '|' + db.store.get('giling:gatedone', []).join();
/** Send what is waiting, then show the result. With andRefresh, also fetch what others changed. */
async function sendOutbox({ andRefresh = false } = {}) {
  if (!db.sb) return;
  const r = await db.flush();
  // A truck that was weighed is then marked done (an update, so it waits until the outbox is empty).
  if (!r.offline && !db.outbox().length) {
    for (const id of db.store.get('giling:gatedone', [])) {
      try { await db.update('gate_visits', { id }, { done_at: new Date().toISOString() }); } catch (e) { if (db.isNetErr(e)) break; }
      db.store.set('giling:gatedone', db.store.get('giling:gatedone', []).filter((x) => x !== id));
    }
  }
  S.online = !r.offline && navigator.onLine;
  if (r.failed.length) toast((r.failed.length > 1 ? t('refusedN')(r.failed.length) + ' ' : '') + errMsg(r.failed[0].error));
  return refresh({ fetch: andRefresh || r.sent > 0 || r.failed.length > 0 });
}
let refreshing = null, again = null;
/**
 * Brings the screen up to date. fetch: download changes first. force: draw even if nothing changed.
 * The screen is only drawn again when something actually changed, so numbers do not flicker.
 */
function refresh({ fetch = true, force = false } = {}) {
  if (!S.session || !S.orgId) return Promise.resolve();
  if (refreshing) { again = { fetch: fetch || again?.fetch, force: force || again?.force }; return refreshing; }
  refreshing = (async () => {
    const org = S.orgId;
    const prev = S.raw && S.raw.orgId === org ? S.raw : null;
    let next = prev || db.cachedOrg(org);
    let changed = !prev;
    if (fetch) {
      try {
        next = await db.loadOrg(org, prev);
        S.online = true;
        changed = !db.sameData(prev, next);
      } catch (e) {
        if (!db.isNetErr(e)) toast(errMsg(e));
        S.online = false;
      }
    }
    if (org !== S.orgId) return; // switched company in the meantime
    S.raw = next;
    const sig = pendSig() + '|' + S.online;
    if (!changed && !force && sig === S.shownSig && S.data) return;
    S.shownSig = sig;
    S.data = db.withPending(S.raw, org);
    rerender(force);
  })().finally(() => {
    refreshing = null;
    if (again) { const a = again; again = null; refresh(a); }
  });
  return refreshing;
}
async function loadMe() {
  try {
    const r = await db.myOrgs();
    S.orgs = r.orgs; S.mine = r.mine;
    db.store.set('giling:me', { orgs: r.orgs, mine: r.mine, email: S.email });
    db.forgetOtherOrgs(r.orgs.map((o) => o.id)); // removed from a company: its saved copy goes too
  } catch (e) {
    const c = db.store.get('giling:me', null);
    if (c && c.email === S.email) { S.orgs = c.orgs; S.mine = c.mine; } else if (!db.isNetErr(e)) toast(errMsg(e));
  }
  if (!S.orgs.some((o) => o.id === S.orgId)) S.orgId = S.orgs[0]?.id || null;
  db.store.set('giling:org', S.orgId);
}
async function pickOrg(id) {
  S.orgId = id;
  db.store.set('giling:org', id);
  S.raw = db.cachedOrg(id);
  S.data = db.withPending(S.raw, id);
  S.mill = null; S.calc = null; S.pv = 'home'; S.wv = 'overview';
  render();
  await refresh({ force: true });
}

// ------------------------------------------------------------ sign in and first start

/** Draws a sign-in or start screen, unless that same screen is already showing (so typing is never wiped). */
function sameScreen(key) {
  if ($('A').dataset.screen === key && !$('A').hidden) return true;
  $('A').dataset.screen = key;
  return false;
}
function codeScreen() {
  if (sameScreen(`code:${S.lang}:${S.email}`)) return;
  $('A').innerHTML = `<div class="auth"><div class="brand">${I.mill}Giling</div><h1 class="ttl">${t('mfaT')}</h1><p class="lab">${t('mfaAsk')}</p>
<form data-form="mfa"><label class="fld"><span>${t('mfaCode')}</span><input name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" autofocus></label>
<p class="ferr" role="alert"></p><button class="pill k" type="submit" style="width:100%">${t('signIn')}</button></form>
<p class="lab" style="margin-top:18px">${t('mfaLost')}</p><button class="swap" data-signout style="margin-top:10px">${t('signOut')}</button></div>`;
}
function authScreen(msg = '') {
  const m = S.authMode; // 'in', 'up', 'forgot' or 'newpw'
  if (sameScreen(`auth:${m}:${S.lang}:${db.configured}`) && !msg) return;
  const title = { in: t('signIn'), up: t('signUp'), forgot: t('forgotT'), newpw: t('newPwT') }[m];
  const sub = { in: t('authSub'), up: t('authSub'), forgot: t('forgotS'), newpw: t('newPwS') }[m];
  const emailF = `<label class="fld"><span>${t('email')}</span><input name="email" type="email" required autocomplete="email" value="${esc(S.lastEmail || '')}"></label>`;
  const pwF = `<label class="fld"><span>${m === 'newpw' ? t('newPw') : t('password')}</span><input name="password" type="password" required minlength="8" autocomplete="${m === 'in' ? 'current-password' : 'new-password'}"></label>`;
  const btn = { in: t('signIn'), up: t('signUp'), forgot: t('sendLink'), newpw: t('saveSet') }[m];
  $('A').innerHTML = `<div class="auth"><div class="brand">${I.mill}Giling</div>
${!db.configured ? `<p class="ferr">${t('notConfigured')}</p>` : `
<h1 class="ttl">${title}</h1><p class="lab">${sub}</p>
<form data-form="auth">${m === 'newpw' ? '' : emailF}${m === 'forgot' ? '' : pwF}
<p class="ferr" id="auth-err" role="alert"></p><p class="fok" id="auth-ok" role="status">${esc(msg)}</p>
<button class="pill k" type="submit" style="width:100%">${btn}</button></form>
${m === 'newpw' ? '' : `<div class="alinks">${m !== 'in' ? `<button class="swap" data-authmode="in">${t('haveAcc')}</button>` : ''}${m !== 'up' ? `<button class="swap" data-authmode="up">${t('noAcc')}</button>` : ''}${m === 'in' ? `<button class="swap" data-authmode="forgot">${t('forgotQ')}</button>` : ''}<a class="swap" href="privasi.html" target="_blank" rel="noopener">${t('privacyL')}</a></div>`}`}
<div class="lang" role="group" style="margin-top:28px"><button data-lang="id" aria-pressed="${isId()}">ID</button><button data-lang="en" aria-pressed="${!isId()}">EN</button></div></div>`;
}
async function onAuth(f) {
  const v = Object.fromEntries(new FormData(f).entries()), err = $('auth-err');
  const email = (v.email || '').trim().toLowerCase();
  const m = S.authMode;
  if (email) S.lastEmail = email;
  err.textContent = '';
  $('auth-ok').textContent = '';
  if (m !== 'forgot' && v.password.length < 8) { err.textContent = t('pwShort'); return; }
  const button = f.querySelector('button');
  button.disabled = true;
  try {
    if (m === 'up') {
      const { data, error } = await db.sb.auth.signUp({ email, password: v.password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      if (!data.session) { S.authMode = 'in'; authScreen(t('checkMail')); return; }
    } else if (m === 'forgot') {
      const { error } = await db.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
      if (error) throw error;
      S.authMode = 'in';
      authScreen(t('linkSent'));
      return;
    } else if (m === 'newpw') {
      // Waits until the login from the email link has been read.
      const { data: cur } = await db.sb.auth.getSession();
      if (!cur.session) throw Object.assign(new Error(t('linkOld')), { code: 'P0001' });
      const { error } = await db.sb.auth.updateUser({ password: v.password });
      if (error) throw error;
      S.authMode = 'in';
      S.recover = false;
      S.recoverDone = true;
      toast(t('pwChanged'));
      render();
      return;
    } else {
      const { error } = await db.sb.auth.signInWithPassword({ email, password: v.password });
      if (error) throw error;
    }
  } catch (e) {
    err.textContent = m === 'forgot' && e.status >= 500 ? t('mailErr') : /invalid login/i.test(e.message) ? t('authErr') : /not confirmed/i.test(e.message) ? t('notConfirmed') : /rate limit|too many/i.test(e.message) ? t('tooMany') : errMsg(e);
  } finally { if (document.body.contains(button)) button.disabled = false; }
}
function setupScreen() {
  if (sameScreen(`setup:${S.lang}:${S.orgs.length}:${S.email}`)) return;
  $('A').innerHTML = `<div class="auth"><div class="brand">${I.mill}Giling</div><h1 class="ttl">${t('setupT')}</h1><p class="lab">${t('setupS')}</p>
<form data-form="org"><label class="fld"><span>${t('company')}</span><input name="org" required maxlength="120" placeholder="PB Winata"></label>
<label class="fld"><span>${t('millName')}</span><input name="mill" required maxlength="80" placeholder="Haurgeulis"></label>
<label class="fld"><span>${t('capT')}</span><input name="cap" type="number" inputmode="decimal" step="any" min="0.1" required value="50"></label>
<p class="ferr" id="org-err" role="alert"></p>
<button class="pill k" type="submit" style="width:100%">${t('create')}</button></form>
<button class="pill o" data-demo style="width:100%;margin-top:12px">${t('demo')}</button>
<p class="lab" style="margin-top:22px">${t('invited')} <b>${esc(S.email)}</b></p>
${S.orgs.length ? `<button class="swap" data-cancel-setup style="margin-top:14px">${t('cancel')}</button>` : ''}
<button class="swap" data-signout style="margin-top:14px">${t('signOut')}</button></div>`;
}
async function onOrg(f) {
  const v = Object.fromEntries(new FormData(f).entries());
  f.querySelector('button').disabled = true;
  try {
    const id = await db.rpc('create_org', { p_name: v.org.trim(), p_mill_name: v.mill.trim(), p_capacity: Number(v.cap) });
    S.setup = false;
    await loadMe();
    await pickOrg(id);
  } catch (e) { $('org-err').textContent = errMsg(e); f.querySelector('button').disabled = false; }
}
async function onDemo(b) {
  b.disabled = true;
  b.textContent = t('demoMaking');
  try {
    const id = await makeDemo(S.lang);
    S.setup = false;
    await loadMe();
    await pickOrg(id);
  } catch (e) { toast(errMsg(e)); b.disabled = false; b.textContent = t('demo'); }
}

// ------------------------------------------------------------ top level

function setMode() {
  const h = location.hash.slice(1);
  mode = h === 'web' || h === 'phone' ? h : innerWidth >= 1000 ? 'web' : 'phone';
}
// Fields someone is typing in on the settings screen; the screen is not redrawn under them.
const dirty = new Set();
const formBusy = () => {
  const a = document.activeElement;
  return dirty.size > 0 || !!(a && a.matches?.('input,select') && a.closest('form[data-form]') && !$('A').contains(a));
};
function rerender(force = false) {
  if (!S.session || !S.data || S.setup || !$('A').hidden) return render();
  if (!force && formBusy()) { S.deferred = true; return; }
  S.deferred = false;
  derive();
  if (mode === 'phone') pShow(S.pv, 'keep'); else wShow(S.wv);
  if (Fx.kind && sh().classList.contains('on') && !sh().querySelector('.okc') && !sh().contains(document.activeElement)) flow();
}
function render() {
  setMode();
  const signedIn = !!S.session, ready = signedIn && !S.needCode && S.orgId && S.data && !S.setup && !S.recover;
  $('A').hidden = ready;
  if (ready) $('A').dataset.screen = '';
  $('P').hidden = !ready || mode !== 'phone';
  $('W').hidden = !ready || mode !== 'web';
  document.documentElement.lang = S.lang;
  if (signedIn && S.needCode) return codeScreen();
  if (!signedIn || S.recover) { if (S.recover) S.authMode = 'newpw'; return authScreen(); }
  if (!ready) {
    if (!S.orgId || S.setup) return setupScreen();
    if (!sameScreen('wait')) $('A').innerHTML = '<div class="auth"><p class="lab">…</p></div>';
    return;
  }
  derive();
  sheet(false);
  if (mode === 'phone') pShow(S.pv === 'mill' ? 'mill' : S.pv); else wShow(S.wv);
}
const openMill = (id) => { S.mill = id; if (mode === 'phone') pShow('mill', 'in-push'); else wShow('mill'); };

// ------------------------------------------------------------ events

document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'auth') onAuth(f);
  else if (f.dataset.form === 'org') onOrg(f);
  else onForm(f);
});
document.addEventListener('focusout', () => {
  // When someone leaves a form they did not change, catch up on anything that was held back.
  setTimeout(() => {
    for (const f of dirty) if (!document.body.contains(f)) dirty.delete(f);
    if (S.deferred && !formBusy()) rerender();
  }, 0);
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-org]')) pickOrg(e.target.value);
  if (e.target.matches('[data-hmill]')) { S.hist.mill = e.target.value; rerender(true); }
  if (e.target.matches('[data-forder]')) Fx.order = e.target.value;
  if (e.target.matches('[data-logwho]')) { S.logWho = e.target.value; rerender(true); }
  if (e.target.matches('[data-pkind]')) {
    // a new kind fills in its usual name, unless someone typed their own
    const f = e.target.form, name = f.elements.name, k = e.target.value;
    const words = Object.values(t('permitKinds')).map((w) => w[0]);
    if (!name.value.trim() || words.includes(name.value.trim())) name.value = k === 'other' ? '' : permitWord(k)[0];
    const h = f.querySelector('[data-phint]');
    if (h) h.textContent = permitWord(k)[1];
  }
  if (e.target.matches('[data-photoin]')) {
    const file = e.target.files?.[0];
    if (!file) return;
    Fx.photoBusy = true; flow();
    shrinkPhoto(file).then((url) => { Fx.photo = url; }).catch(() => { Fx.err = t('photoErr'); }).finally(() => { Fx.photoBusy = false; if (Fx.kind === 'buy') flow(); });
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  const fm = el.closest?.('form[data-form]');
  if (fm && !['auth', 'org', 'reset', 'newpw', 'mfa'].includes(fm.dataset.form)) dirty.add(fm);
  if (el.type === 'range' && el.dataset.k && S.calc && el.dataset.k in S.calc) { S.calc[el.dataset.k] = +el.value; updCalc(el.id.slice(0, 2)); return; }
  if (el.matches('[data-who-input]')) {
    Fx.whoName = el.value;
    const list = Fx.kind === 'sell' ? S.data.buyers : S.data.farmers;
    const ex = list.find((p) => p.name.toLowerCase() === el.value.trim().toLowerCase());
    Fx.who = ex ? ex.id : null;
    const pos = el.selectionStart;
    flow();
    const ni = sh().querySelector('[data-who-input]');
    if (ni) { ni.focus(); ni.setSelectionRange(pos, pos); }
    return;
  }
  if (el.matches('[data-plate]')) { Fx.plate = el.value; return; }
  if (el.matches('[data-phone]')) { Fx.phone = el.value; return; }
  if (el.matches('[data-extra]')) {
    Fx.extra[el.dataset.extra] = el.value.replace(',', '.');
    if (el.dataset.extra === 'deduction' || el.dataset.extra === 'advance') {
      const k = el.selectionStart;
      flow();
      const ni = sh().querySelector(`[data-extra="${el.dataset.extra}"]`);
      if (ni) { ni.focus(); ni.setSelectionRange(k, k); }
    }
  }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button,tr[data-wmill]');
  if (!b) return;
  const d = b.dataset;
  if (d.lang) { S.lang = d.lang; db.store.set('giling:lang', d.lang); document.documentElement.lang = d.lang; if (S.session && S.data && !S.setup) rerender(); else render(); return; }
  if (d.authmode) { S.authMode = d.authmode; authScreen(); return; }
  if ('signout' in d) {
    // Forget this phone's copy of the company data first, so nothing stays behind even with no signal.
    db.clearCache(); S.orgId = null; db.store.set('giling:org', null);
    try { await db.sb.auth.signOut(); } catch { /* no signal */ }
    try { await db.sb.auth.signOut({ scope: 'local' }); } catch { /* already out */ }
    if (db.PREVIEW) location.reload(); // the preview signs the sample owner in again
    return;
  }
  if ('demo' in d) { onDemo(b); return; }
  if ('newOrg' in d) { S.setup = true; render(); return; }
  if ('cancelSetup' in d) { S.setup = false; render(); return; }
  if (!V) return;
  if (d.wk !== undefined && d.pre) { wkPick(b); return; }
  if (d.cdot !== undefined) { const c = $('car'), k = c.children[+d.cdot]; c.scrollTo({ left: k.offsetLeft - c.offsetLeft - 20, behavior: RM ? 'auto' : 'smooth' }); return; }
  if ('flush' in d) { sendOutbox(); return; }
  if ('lbclose' in d) { closePhoto(); return; }
  if (d.tab || d.go || d.wv || d.wmill || d.mill || d.watchgo || 'back' in d) dirty.clear();
  if (d.watchgo === 'legal') { if (mode === 'phone') pShow('legal', 'in-push'); else wShow('legal'); return; }
  if (d.watchgo) { S.watch = d.watchgo; if (mode === 'phone') pShow('watch', 'in-push'); else wShow('watch'); return; }
  if (d.tab) pShow(d.tab);
  else if (d.go) pShow(d.go);
  else if (d.wv) wShow(d.wv);
  else if (d.wmill) openMill(d.wmill);
  else if (d.mill) openMill(d.mill);
  else if ('back' in d) pShow(S.pv === 'money' || S.pv === 'history' || S.pv === 'books' || S.pv === 'watch' || S.pv === 'legal' ? S.back : 'home', 'in-pop');
  else if (d.cmp) { S.cmp = d.cmp; rerender(); }
  else if (d.hkind || d.hper) { if (d.hkind) S.hist.kind = d.hkind; if (d.hper) S.hist.period = d.hper; rerender(true); }
  else if ('xlsx' in d) downloadXlsx();
  else if (d.pay) {
    if (!confirm(t('payQ'))) return;
    const [table, id] = d.pay.split(':');
    try { await db.update(table, { id }, { paid: true }); toast(t('paidOk')); await refresh(); } catch (er) { toast(errMsg(er)); }
  }
  else if (d.cm || d.cmset) { setCalc(d.cm || d.cmset); if (d.cmset) wShow('margin'); else rerender(); }
  else if (d.done) { S.dismissed.add(d.done); db.store.set('giling:dismissed', [...S.dismissed].slice(-300)); toast(isId() ? 'Ditandai selesai' : 'Marked done'); rerender(); }
  else if (d.hide) {
    if (!confirm(t('hideQ'))) return;
    const [table, id] = d.hide.split(':');
    try { await db.update(table, { id }, { deleted_at: new Date().toISOString() }); toast(t('hidden')); await refresh(); } catch (er) { toast(errMsg(er)); }
  } else if (d.svc) {
    try { await db.update('machines', { id: d.svc }, { last_service_on: V.day }); toast(t('servicedOk')); await refresh(); } catch (er) { toast(errMsg(er)); }
  } else if (d.book) { S.book = d.book; rerender(true); }
  else if (d.watch) { S.watch = d.watch; rerender(true); }
  else if (d.photoid !== undefined) showPhoto(d.photo, d.photoid);
  else if (d.okyes) {
    const [table, id] = d.okyes.split(':');
    try {
      if (table === 'pay') await db.update('paddy_purchases', { id }, { pay_ok_at: new Date().toISOString() });
      else await db.update(table, { id }, { approved_at: new Date().toISOString() });
      toast(t('okDone')); await refresh({ force: true });
    } catch (er) { toast(errMsg(er)); }
  } else if (d.okno) {
    if (!confirm(t('okNoQ'))) return;
    const [table, id] = d.okno.split(':');
    try { await db.update(table, { id }, { deleted_at: new Date().toISOString() }); toast(t('okRefused')); await refresh({ force: true }); } catch (er) { toast(errMsg(er)); }
  } else if (d.photorule) {
    const m = V.mills.find((x) => x.id === d.photorule);
    if (!m) return;
    try { await db.update('mills', { id: m.id }, { need_photo: !m.need_photo }); toast(t('setSaved')); await refresh({ force: true }); } catch (er) { toast(errMsg(er)); }
  }
  else if (d.print) { const [kind, id] = d.print.split(':'); printReceipt(kind, id, b); }
  else if ('repay' in d) { S.repayFor = d.repay || null; dirty.clear(); rerender(true); if (S.repayFor) setTimeout(() => document.querySelector('form[data-form=repay] input')?.focus(), 50); }
  else if (d.closeorder) {
    if (!confirm(t('closeQ'))) return;
    try { await db.update('orders', { id: d.closeorder }, { closed_at: new Date().toISOString() }); toast(t('closed')); await refresh({ force: true }); } catch (er) { toast(errMsg(er)); }
  } else if ('backup' in d) downloadBackup(b);
  else if ('mfastart' in d) mfaStart();
  else if ('mfacancel' in d) {
    const id = S.mfa?.enroll?.id;
    S.mfa = { on: null, enroll: null };
    document.querySelectorAll('[data-mfa]').forEach((x) => { x.innerHTML = mfaBlock(); });
    if (id) db.sb.auth.mfa.unenroll({ factorId: id }).catch(() => {});
  } else if (d.mfaoff) {
    if (!confirm(t('mfaOffQ'))) return;
    const { error } = await db.sb.auth.mfa.unenroll({ factorId: d.mfaoff });
    if (error) { toast(db.isNetErr(error) ? t('needSignal') : errMsg(error)); return; }
    await db.sb.auth.refreshSession().catch(() => {});
    S.mfa = { on: null, enroll: null };
    toast(t('mfaOffDone'));
    document.querySelectorAll('[data-mfa]').forEach((x) => { x.innerHTML = mfaBlock(); });
  } else if (d.unpd) {
    if (!confirm(t('pdpQ'))) return;
    const [table, id] = d.unpd.split(':');
    try { await db.update(table, { id }, table === 'farmers' ? { phone: null, village: null } : { phone: null }); toast(t('pdpDone')); await refresh({ force: true }); } catch (er) { toast(errMsg(er)); }
  } else if (d.unmember) {
    if (!confirm(t('remove') + '?')) return;
    try { await db.remove('memberships', { id: d.unmember }); await refresh(); } catch (er) { toast(errMsg(er)); }
  } else if (d.weigh) {
    const v = V.gate.find((x) => x.id === d.weigh);
    if (!v) return;
    S.mill = v.mill_id;
    startFlow('buy', { gate: v.id, who: v.farmer_id || null, whoName: S.data.farmers.find((f) => f.id === v.farmer_id)?.name || '' });
  } else if ('newmill' in d) millSheet();
  else if (d.permit) permitSheet(d.permit, d.renew || null);
  else if ('add' in d) { sh().classList.contains('on') ? sheet(false) : (addKinds().length === 1 ? startFlow(addKinds()[0]) : menu()); }
  else if (d.flow) startFlow(d.flow);
  else if (d.fm) { const keep = { who: Fx.who, whoName: Fx.whoName, item: Fx.item, plate: Fx.plate, phone: Fx.phone }; S.mill = d.fm; startFlow(Fx.kind, keep); }
  else if (d.fgate) {
    const v = V.gate.find((x) => x.id === d.fgate);
    Fx.gate = Fx.gate === d.fgate ? null : d.fgate;
    if (Fx.gate && v?.farmer_id) { Fx.who = v.farmer_id; Fx.whoName = S.data.farmers.find((f) => f.id === v.farmer_id)?.name || ''; }
    flow();
  } else if (d.fw !== undefined) {
    Fx.who = d.fw || null;
    const list = Fx.kind === 'sell' ? S.data.buyers : S.data.farmers;
    Fx.whoName = d.fw ? list.find((p) => p.id === d.fw)?.name || '' : '';
    flow();
  } else if ('fwnew' in d) { Fx.who = null; flow(); }
  else if (d.fitem) { Fx.item = d.fitem; flow(); }
  else if ('nx' in d) {
    if (b.disabled) return;
    const er = checkStep();
    if (er) { Fx.err = er; flow(); return; }
    Fx.step++;
    flow();
  } else if (d.key) {
    const k = Fx.kind, n = Fx.step;
    const key = { buy: ['a', 'b', 'c'], mill: ['a', 'b'], sell: ['a', 'b'] }[k]?.[n - 2];
    if (!key) return;
    const dec = k === 'buy' && n === 3;
    let v = Fx[key];
    if (d.key === '⌫') v = v.slice(0, -1);
    else if (d.key === ',') { if (!v.includes(',')) v = (v || '0') + ','; }
    else if (!(dec && v.includes(',') && v.split(',')[1].length >= 1) && v.replace(',', '').length < (dec ? 3 : 7)) v = (v === '0' ? '' : v) + d.key;
    Fx[key] = v;
    flow();
    const r = $('ro');
    if (r) { r.classList.remove('stamp'); void r.offsetWidth; r.classList.add('stamp'); }
  } else if ('sback' in d) { if (Fx.step > 1 && Fx.kind !== 'truck') { Fx.step--; flow(); } else menu(); }
  else if ('save' in d) { b.disabled = true; await saveFlow(); }
  else if ('close' in d) { Fx.kind = ''; sheet(false); }
});
['p', 'w'].forEach((p) => $(p + '-scrim').addEventListener('click', () => { Fx.kind = ''; sheet(false); }));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (document.querySelector('.lb')) { closePhoto(); return; } Fx.kind = ''; sheet(false); return; }
  if (mode !== 'web' || !V || e.target.matches?.('input,select,textarea') || sh().classList.contains('on') || $('W').hidden) return;
  if (e.key === 'Enter' && e.target.dataset?.wmill) { openMill(e.target.dataset.wmill); return; }
  const k = e.key.toLowerCase();
  if (/^[1-9]$/.test(k) && V.snaps[+k - 1]) openMill(V.snaps[+k - 1].id);
  else if (k === 'o') wShow('overview');
  else if (k === 'u' && V.money) wShow('margin');
  else if (k === 'b' && V.money) wShow('money');
  else if (k === 'r') wShow('history');
  else if (k === 'k' && V.books.length) wShow('books');
  else if (k === 'p' && V.watch.length) wShow('watch');
  else if (k === 'l' && V.legal) wShow('legal');
});
let rz;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const old = mode; setMode(); if (old !== mode) render(); }, 200); });
addEventListener('hashchange', () => render());
addEventListener('online', () => { S.online = true; sendOutbox(); });
addEventListener('offline', () => { S.online = false; if (S.session && S.data) rerender(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.session) sendOutbox({ andRefresh: true }); });
setInterval(() => { if (!document.hidden && S.session && S.orgId && !sh().classList.contains('on')) sendOutbox({ andRefresh: true }); }, 60000);

// ------------------------------------------------------------ start

async function onSession(session) {
  const before = S.session?.user?.id;
  S.session = session;
  S.email = session?.user?.email?.toLowerCase() || '';
  db.setUser(S.email);
  if (!session) { S.needCode = false; S.mfa = null; S.orgs = []; S.mine = []; S.raw = S.data = null; V = null; S.pv = 'home'; S.wv = 'overview'; S.mill = null; S.calc = null; S.setup = false; render(); return; }
  // With 2-step login on, a password alone opens nothing: not even the copy saved on this phone.
  try {
    const { data: lv } = await db.sb.auth.mfa.getAuthenticatorAssuranceLevel();
    S.needCode = lv?.nextLevel === 'aal2' && lv?.currentLevel !== 'aal2';
  } catch { S.needCode = false; }
  if (S.needCode) { S.raw = S.data = null; V = null; render(); return; }
  if (S.recover) { render(); if (S.data) return; }
  if (before === session.user.id && S.data) return;
  await loadMe();
  if (S.orgId) {
    S.raw = db.cachedOrg(S.orgId);
    S.data = db.withPending(S.raw, S.orgId);
    render();
    await sendOutbox({ andRefresh: true });
  } else render();
}
export async function start() {
  if (db.PREVIEW) setTimeout(() => toast(t('previewNote')), 1200);
  // Opened from the "forgot password" email: show the new-password form straight away.
  if (/type=recovery/.test(location.hash + location.search)) S.recover = true;
  render();
  if (!db.configured) return;
  db.sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY' && !S.recoverDone) S.recover = true; // came from the "forgot password" email
    setTimeout(() => onSession(session), 0);
  });
}
