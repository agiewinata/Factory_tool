// Everything the screens show, worked out from the records in one go. The sums themselves are in model.ts.
import * as M from './model';
import { saved } from './storage';
import type { Words } from './i18n';
import type { Id, Membership, Org, OrgData, Role } from './types';

/** The numbers in the "buy or wait" calculator: for mill `m`. */
export interface Calc { m: Id; paddy: number; yield: number; sell: number; proc: number; byp: number }
export type CalcKey = Exclude<keyof Calc, 'm'>;
export type MillStatus = 'run' | 'alert' | 'pause';

export interface ViewInput {
  data: OrgData; mine: Membership[]; orgs: Org[]; me: Id | null; email: string; orgId: Id; dismissed: Set<string>;
}

export const gateDone = () => saved.get<Id[]>('giling:gatedone', []);

export function makeView(s: ViewInput, words: Words) {
  const d = s.data, now = Date.now();
  const roles = (millId: Id | null): Role[] => M.rolesFor(s.mine, s.email, s.orgId, millId);
  const mills = d.mills || [];
  const snaps = mills.map((m) => M.millSnapshot(d, m, now));
  const anyRoles = [...new Set(mills.flatMap((m) => roles(m.id)).concat(roles(null)))];
  const canSee = (what: M.Can) => M.can(anyRoles, what);
  const money = canSee('money');
  const millIds = mills.map((m) => m.id);
  const snapOf = (id: Id | null | undefined) => snaps.find((x) => x.id === id);
  const names = M.peopleNames(d);
  const day = M.dayKey(now);

  const tax = d.tax ? M.taxMonth(d.tax, now, d.turnover, (d.sales || []).filter((r) => r._pending)) : null;
  const limit = s.orgs.find((o) => o.id === s.orgId)?.approve_over_rp || null;
  const owner = M.can(roles(null), 'approve');
  const gone = gateDone();

  /** The name of who did something: "you" for this person, '' when it is not known. */
  const who = (uid?: Id | null) => (uid && uid === s.me ? words.you : (uid && names.get(uid)) || '');
  const farmerName = (id?: Id | null) => d.farmers.find((f) => f.id === id)?.name || '–';
  /** Names for a warning sign, for its text. */
  const sigNames = (g: M.Signal) => ({
    who: who(g.by), millName: snapOf(g.mill)?.name || '', farmer: g.farmerId ? farmerName(g.farmerId) : '',
    itemName: g.item ? (words.items[g.item as keyof Words['items']] || String(g.item)).toLowerCase() : '',
  });

  const ok = money || owner ? M.approvals(d, millIds, limit) : { adv: [], exp: [], pay: [], no: [], count: 0 };
  const sig = canSee('signals') ? M.signals(d, mills, now) : [];

  // Alerts: what waits for the owner, the warning signs, and everything else that needs a look.
  const usual: M.Alert[] = M.alerts(d, snaps, money ? tax : null, now)
    .filter((a) => a.kind !== 'loss' || money)
    .map((a) => (a.kind === 'orderDue'
      ? { ...a, buyerName: d.buyers?.find((b) => b.id === a.buyerId)?.name || '', itemName: words.items[a.item as keyof Words['items']] || a.item }
      : a));
  const status = (x: M.MillSnapshot): MillStatus => (usual.some((a) => a.mill === x.id && a.level === 'bad') ? 'alert' : x.running ? 'run' : 'pause');
  const okWait: M.Alert[] = owner && ok.count
    ? [{ id: `ok:${ok.count}:${[...ok.adv, ...ok.exp, ...ok.pay].map((r) => r.id.slice(0, 4)).join('')}`, mill: null, level: 'warn', kind: 'okWait', count: ok.count }] : [];
  // Whoever pays has to know what the owner does not want paid; the owner has to know when more cash went out than there was.
  const saidNo = owner || !canSee('payFarmer') ? [] : ok.no.map((r): M.Alert => ({
    id: `no:${r.id}:${r.pay_no_at}`, mill: r.mill_id, level: 'warn', kind: 'payNo', farmer: farmerName(r.farmer_id), amount: M.dueOf(r), why: r.pay_no_why, record: { table: 'paddy_purchases', id: r.id },
  }));
  const noCash = !owner ? [] : mills.flatMap((m): M.Alert[] => {
    const box = M.cashSince(d, m.id, '9');
    return box && box.expected < 0 ? [{ id: `nocash:${m.id}:${box.since}`, mill: m.id, millName: m.name, level: 'bad', kind: 'cashNeg', short: -box.expected }] : [];
  });
  const found = [...noCash, ...saidNo, ...sig.map((g): M.Alert => ({ ...g, ...sigNames(g), sig: true })), ...usual];
  const all = [...okWait, ...found.filter((a) => a.level === 'bad'), ...found.filter((a) => a.level !== 'bad')];

  const isDone = (a: M.Alert) => s.dismissed.has(a.id) && !M.STAYS.has(a.kind);

  const permits = canSee('permitsSee') ? M.permitRows(d, millIds, now) : [];

  return {
    now, day, mills, snaps, roles, anyRoles, tax, millIds, snapOf, status, money, canSee, limit, owner, names, who, farmerName, sigNames,
    /** The mills where this person may do something. */
    millsWhere: (what: M.Can) => mills.filter((m) => M.can(roles(m.id), what)),
    /** May this person do something at this mill? */
    canAt: (millId: Id | null, what: M.Can) => M.can(roles(millId), what),
    company: s.orgs.find((o) => o.id === s.orgId)?.name || '',
    prices: M.paddyPriceDays(d, millIds, now, 30),
    farmers: M.farmerRanking(d, millIds, now),
    gate: M.gateQueue(d, millIds, now).filter((v) => !gone.includes(v.id)),
    tl: M.timeline(d, mills, now),
    owed: money ? M.owed(d, millIds, now) : null,
    advLeft: M.advanceLeft(d),
    orders: M.orderRows(d, millIds, now),
    exp: M.expenseSummary(d, millIds, day, 30),
    permits,
    ok,
    /** What needs a look, equal things together, the most urgent first. */
    needs: M.groupNeeds(all.filter((a) => !isDone(a))),
    /** The same that someone already marked as checked. */
    checked: all.filter(isDone),
    cash: canSee('cashCount') ? M.cashRows(d, millIds) : [],
  };
}
export type View = ReturnType<typeof makeView>;

/** The calculator starts from today's real numbers of a mill. */
export function startCalc(V: View, millId: Id | null): Calc | null {
  const s = V.snapOf(millId);
  if (!s) return null;
  const tm = s.terms;
  return {
    m: s.id,
    paddy: Math.round(tm.paddy ?? s.mill.hpp_per_kg ?? 7500),
    yield: +(tm.yield ?? 62).toFixed(1),
    sell: Math.round(tm.sell ?? (s.mill.het_per_kg ?? 13500) - 600),
    proc: tm.proc, byp: tm.byp,
  };
}
