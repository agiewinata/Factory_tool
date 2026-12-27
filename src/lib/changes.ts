// The list of who changed what, in words: "Rini deleted: paddy purchase of Pak Asep, 3.971 kg".
import { findRecord } from './lines';
import * as M from './model';
import type { App } from './store';
import type { Words } from './i18n';
import type { Activity } from './types';

export interface ChangeLine { who: string; text: string; /** Below it: what changed, the amount, the reason. */ more: string[]; bad: boolean }
type Fields = Record<string, any>;

/** The changes with a verb of their own; any other says "changed". */
const VERBS = ['deleted_at', 'pay_no_why', 'pay_ok_at', 'approved_at', 'paid', 'closed_at', 'done_at', 'last_service_on'] as const;
/** The field that is empty again when one of them was taken back. */
const isBack = (verb: string, r: Fields) => (verb === 'paid' ? r.paid === false : ['deleted_at', 'pay_no_why', 'pay_ok_at', 'approved_at'].includes(verb) && r[verb] === null);
/** What was done goes before what fell away with it: a yes that takes a no away is a yes. */
const verbOf = (changed: string[], r: Fields): (typeof VERBS)[number] | 'other' => {
  const fits = VERBS.filter((verb) => changed.includes(verb));
  return fits.find((verb) => !isBack(verb, r)) ?? fits[0] ?? 'other';
};

/** The parts of a record that can be typed wrongly: the name of each, and how it is written. */
const parts = ({ V, data, t, f }: App): Record<string, [string, (v: any) => string]> => {
  const kg = (v: unknown) => f.kilos(Number(v || 0)), rp = (v: unknown) => f.rp(Number(v || 0));
  return {
    farmer_id: [t('farmer'), (v) => (v ? V.farmerName(v) : t('mixed'))], buyer_id: [t('buyer'), (v) => data.buyers.find((b) => b.id === v)?.name ?? '–'],
    item: [t('itemL'), (v: 'rice') => t('items')[v]], kind: [t('expKind'), (v: 'other') => t('expKinds')[v]], spent_on: [t('dateL'), (v) => f.dateYear(String(v).slice(0, 10))],
    gross_kg: [t('weightL'), kg], kg: [t('weightL'), kg], deduction_kg: [t('deductionL'), kg], moisture_pct: [t('moistL'), (v) => f.pct(Number(v))], paddy_kg: [t('paddyKg'), kg], rice_kg: [t('riceKg'), kg],
    price_per_kg: [t('priceL'), rp], advance_rp: [t('advTake'), rp], amount_rp: [t('amountL'), rp],
  };
};
/** "Weight: 3.971 kg is now 3.970 kg", for everything that is different in the right record. */
const corrected = (app: App, was: Fields, now: Fields) => Object.entries(parts(app))
  .filter(([key]) => key in was && key in now).map(([key, [name, write]]) => [name, write(was[key]), write(now[key])])
  .filter(([, a, b]) => a !== b).map(([name, a, b]) => app.t('logFrom')(name, a, b));

/** Whose record it was, or its own name. */
const nameOf = ({ V, data }: App, r: Fields) => (r.farmer_id ? V.farmerName(r.farmer_id) : r.buyer_id ? data.buyers.find((b) => b.id === r.buyer_id)?.name : r.name || r.plate || r.email) ?? '';
/** What was paid in this one change: a part, or what was left when it was marked as paid. */
const amountOf = ({ data }: App, a: Activity, r: Fields, verb: string) => {
  const due = r.total_rp == null ? null : Number(r.total_rp) - Number(r.advance_rp || 0);
  return r.amount_rp ?? (due !== null && verb === 'paid' ? due - (M.partsOf(data).get(a.row_id)?.total ?? 0) : due) ?? r.counted_rp;
};

export function changeLine(app: App, a: Activity): ChangeLine {
  const { V, data, t, f } = app, changed = a.changed || [], r: Fields = a.fields || {};
  const who = V.who(a.user_id) || a.email?.split('@')[0] || t('someone');
  const thing = t('logThing')[a.table_name as keyof Words['logThing']] || a.table_name, words = t('logVerb'), back = t('logBack');
  // A payment belongs to a purchase or a sale, so it goes by the name of that.
  const paidFor = a.table_name === 'payments' && findRecord(data, r.purchase_id ? 'paddy_purchases' : 'sales', r.purchase_id ?? r.sale_id);
  const name = nameOf(app, paidFor || r), fix = M.fixOf(data, a);
  if (fix) return { who, text: [`${t('logFixed')} ${thing}`, name].filter(Boolean).join(' '), more: corrected(app, r, fix), bad: false };

  const verb = a.action === 'DELETE' ? 'DELETE' : a.action === 'INSERT' ? 'part' : verbOf(changed, r);
  const undone = isBack(verb, r), kg = r.gross_kg ?? r.kg ?? r.rice_kg, amount = amountOf(app, a, r, verb);
  const fields = verb === 'other' ? changed.map((c) => t('logField')[c as keyof Words['logField']]).filter(Boolean).join(', ') : '';
  return {
    who, text: [undone ? back[verb as keyof typeof back] : words[verb], verb === 'part' ? '' : thing, name].filter(Boolean).join(' '),
    more: [kg != null && f.kilos(Number(kg)), amount != null && f.rp(Number(amount)), (verb === 'part' || (verb === 'paid' && !undone)) && t('hows')[(r.how ?? r.paid_how ?? 'cash') as 'cash'].toLowerCase(), verb === 'pay_no_why' && r.pay_no_why, fields].filter((x): x is string => !!x),
    bad: !undone && ['deleted_at', 'DELETE'].includes(verb),
  };
}
