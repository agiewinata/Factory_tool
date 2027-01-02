// Everything the screens show about one mill, worked out from its records in one go. The sums themselves are in model.ts.
import * as M from './model';
import { saved } from './storage';
import type { Words } from './i18n';
import type { Id, Membership, Mill, OrgData, Role } from './types';

/** The numbers in the "buy or wait" calculator. */
export interface Calc { paddy: number; yield: number; sell: number; proc: number; byp: number }
export type CalcKey = keyof Calc;
export type MillStatus = 'run' | 'alert' | 'pause';

export interface ViewInput {
  /** The whole company: the view picks out what belongs to `mill`. */
  all: OrgData; mill: Mill; mine: Membership[]; me: Id | null; email: string; marks: M.Marks;
}

export const gateDone = () => saved.get<Id[]>('giling:gatedone', []);

export function makeView(s: ViewInput, words: Words) {
  const { mill } = s, now = Date.now(), day = M.dayKey(now), ids = [mill.id];
  const data = M.ofMill(s.all, mill.id);
  const roles: Role[] = M.rolesFor(s.mine, s.email, s.all.orgId, mill.id), rolesInAll = M.rolesFor(s.mine, s.email, s.all.orgId, null);
  /** May this person do something here? And at every mill of the company? */
  const canSee = (what: M.Can) => M.can(roles, what), canAll = (what: M.Can) => M.can(rolesInAll, what);
  const money = canSee('money'), owner = canAll('approve');
  const snap = M.millSnapshot(data, mill, now);
  const names = M.peopleNames(data);
  // The tax is on the sales of all mills together.
  const tax = data.tax ? M.taxMonth(data.tax, now, data.turnover, (s.all.sales || []).filter((r) => r._pending)) : null;
  const limit = mill.approve_over_rp || null;
  const gone = gateDone();

  const who = (uid?: Id | null) => (uid && names.get(uid)) || words.someone;
  const farmerName = (id?: Id | null) => data.farmers.find((f) => f.id === id)?.name || '–';
  /** Names for a warning sign, for its text. */
  const sigNames = (g: M.Signal) => ({
    who: who(g.by), millName: mill.name, farmer: g.farmerId ? farmerName(g.farmerId) : '', buyer: data.buyers.find((b) => b.id === g.buyerId)?.name ?? '',
    itemName: g.item ? (words.items[g.item as keyof Words['items']] || String(g.item)).toLowerCase() : '',
  });

  const ok = money ? M.approvals(data, ids, limit) : { adv: [], exp: [], pay: [], count: 0 };
  const sig = canSee('signals') ? M.signals(data, [mill], now) : [];
  const openSigns = sig.filter((g) => !M.isMarked(s.marks, g, now)); // the warning signs nobody marked as checked yet

  // Alerts: what waits for the owner, the worst warning signs, what people wrote, and what the records say needs a look.
  const found = M.alerts(data, [snap], money ? tax : null, now)
    .filter((a) => (a.kind !== 'loss' || money) && (a.kind !== 'tollTerms' || canSee('tollDeal')) && (a.kind !== 'buyerLate' || money))
    .map((a) => (a.kind === 'orderDue' ? { ...a, buyerName: data.buyers.find((b) => b.id === a.buyerId)?.name || '', itemName: words.items[a.item as keyof Words['items']] || a.item } : a));
  const waiting: M.Alert[] = owner && ok.count
    ? [{ id: `ok:${ok.count}:${[...ok.adv, ...ok.exp, ...ok.pay].map((r) => r.id.slice(0, 4)).join('')}`, mill: mill.id, level: 'warn', kind: 'okWait', count: ok.count, go: 'approvals' }] : [];
  const signs: M.Alert[] = openSigns.filter((g) => g.level === 'bad').map((g) => ({ ...g, ...sigNames(g), sig: true, go: 'warnings' }));
  const alerts = M.worstFirst([...waiting, ...signs, ...M.writtenAlerts(data, s.me, owner, now), ...found]).filter((a) => !M.isMarked(s.marks, a, now));
  const status: MillStatus = alerts.some((a) => a.level === 'bad' && !a.sig) ? 'alert' : snap.running ? 'run' : 'pause';

  const buyers = money ? M.buyerRows(data, ids, now) : [];
  const permits = canSee('permitsSee') ? M.permitRows(data, ids, now) : [];
  return {
    now, day, mill, snap, /** There is more than one mill. */ many: s.all.mills.length > 1, data, tax, alerts, status, canSee, canAll, money, owner, limit, names, who, farmerName, sigNames, ok, sig, openSigns, permits,
    prices: M.paddyPriceDays(data, ids, now, 30),
    best: M.farmerRanking(data, ids, now),
    gate: M.gateQueue(data, ids, now).filter((v) => !gone.includes(v.id)),
    tl: M.timeline(data, [mill], now),
    owed: money ? M.owed(data, ids, now) : null,
    advLeft: M.advanceLeft(data),
    orders: M.orderRows(data, ids, now),
    lots: M.lotRows(data, now),
    buyers, lateBuyers: buyers.filter((b) => b.lateRp > 0).length,
    /** Farmers to call before their harvest. */
    calls: M.plantingRows(data, now).filter((p) => p.call).length,
    exp: M.expenseSummary(data, ids, day, 30),
    /** Permits that ran out, or do within 30 days. */
    urgentPermits: permits.filter((p) => p.daysLeft != null && p.daysLeft <= 30),
    cash: canSee('cashCount') ? M.cashRows(data, ids) : [],
    /** Reports to the owner: all of them for the owner, their own for the others. */
    reports: M.noticeRows(data, 'report', now),
    warnings: M.noticeRows(data, 'alert', now),
  };
}
export type View = ReturnType<typeof makeView>;

/** The calculator starts from today's real numbers of the mill. */
export function startCalc({ snap: { terms, mill } }: View): Calc {
  return {
    paddy: Math.round(terms.paddy ?? mill.hpp_per_kg ?? 7500),
    yield: +(terms.yield ?? 62).toFixed(1),
    sell: Math.round(terms.sell ?? (mill.het_per_kg ?? 13500) - 600),
    proc: terms.proc, byp: terms.byp,
  };
}
