// English words for keeping watch: scale photos, approvals, cash counts, warning signs and the history of changes.
import type { Fmt } from '../i18n';
import type { watch as id } from './id-watch';

export const watch: typeof id = {
  watchT: 'Oversight',
  someone: 'someone', loading: 'Loading…', photoBtn: 'Scale photo', photoTake: 'Take a photo of the scale', photoAgain: 'Retake photo', photoMust: 'required',
  photoNeed: 'This mill needs a photo of the scale. Take it first.', photoNotYet: 'The scale photo has not been sent yet. Try again when there is signal.', photoErr: 'The photo could not be opened. Try again.',
  photoBy: (w: string) => `Weighed and photographed by ${w}.`, photoRule: 'Scale photo required', photoOn: 'on: purchases without a photo are refused', photoOff: 'not required',
  okWaiting: 'Waiting for approval', okForYou: 'need your answer', okWaitOwner: 'Waiting for the owner', okLimit: 'Needs approval above', okLimitOff: 'Off', okLimitOffS: 'everything is recorded at once',
  okYes: 'Approve', okPayYes: 'Clear to pay', okNo: 'Refuse', okNoQ: 'Refuse and delete this record?', okDone: 'Approved.', okRefused: 'Refused and deleted.',
  okAsked: (w: string, d: string) => `asked by ${w}, ${d}`, okBought: (w: string, d: string) => `weighed by ${w}, ${d}`, okAdv: 'Advances', okExp: 'Expenses', okPay: 'Payments to farmers',
  okNone: 'Nothing is waiting for approval.', okRulesT: 'Rules', okLimitL: 'Approval limit (Rp). Leave empty to turn it off.',
  okLimitHint: 'Advances, expenses and payments to farmers above this wait for your approval first. Your own records do not.',
  okSent: 'This advance waits for the owner to approve it.', needsOkErr: 'A payment above the limit needs the owner to approve it first.', payNeedsOk: 'Needs owner OK',
  cashLast: 'Last count', cashNone: 'No cash counts yet.', cashShortT: 'Short in the cash box', cashShortS: 'at each mill\'s last count',
  cashCountT: 'Count the cash', cashCountL: 'Cash in the box now (Rp)', cashSave: 'Save count',
  cashHint: 'Count the cash in the box and type the amount. The app works out what should be there: the last count, plus paid sales and advances paid back, minus payments to farmers, expenses and advances given. What was paid by bank transfer is left out.',
  cashFirst: 'first count', cashExact: 'exact', cashNear: (x: string) => `off by ${x}`, cashShortL: (x: string) => `${x} short`, cashOverL: (x: string) => `${x} over`, cashShould: (x: string) => `should be ${x}`,
  partsT: 'How it adds up', cashShouldL: 'Should be there', cashAll: 'All counts',
  cashParts: { opening: 'Last count', sales: 'Sales, cash', repaid: 'Advances paid back, cash', paddy: 'Paid to farmers, cash', expenses: 'Expenses, cash', advances: 'Advances given, cash' },
  sigOpen: 'To check', sigWeek: 'last 7 days', sigChecked: 'Checked', sigCheckedS: 'marked as checked', sigDone: 'Checked',
  sigHint: 'A warning sign is not proof of cheating. Check the record first, then ask the person kindly.', sigOpenL: 'To check', sigSeenL: 'Checked', sigNone: 'No warning signs. Everything looks normal.',
  sig: {
    cashShort: (g: any, f: Fmt): [string, string] => [`${g.millName} cash box is ${f.rp(g.short)} short`, `Counted by ${g.who}: ${f.rp(g.counted)}, should be ${f.rp(g.expected)}.`],
    recountShort: (g: any, f: Fmt): [string, string] => [`${g.itemName} stock at ${g.millName} was ${f.kg(g.kg)} short at a recount`, `Recorded by ${g.who}.`],
    yieldDrop: (g: any, f: Fmt): [string, string] => [`${f.pct(g.yield)} yield at ${g.millName}, usually ${f.pct(g.usual)}`, `About ${f.kg(g.lostKg)} less rice than usual. Recorded by ${g.who}.`],
    priceHigh: (g: any, f: Fmt): [string, string] => [`${g.farmer}'s paddy bought at ${f.rp(g.price)}/kg, usually ${f.rp(g.usual)}`, `${f.rp(g.extraRp)} more than usual at ${g.millName}. Recorded by ${g.who}.`],
    twice: (g: any, f: Fmt): [string, string] => [`${g.farmer} recorded twice with the same weight, ${f.kg(g.kg)}`, `At ${g.millName} on the same day. It may have been paid twice. Recorded by ${g.who}.`],
    night: (g: any): [string, string] => [`${g.who} made ${g.count} money records at night`, 'Between 22:00 and 05:00.'],
    manyHides: (g: any): [string, string] => [`${g.who} deleted ${g.count} records this week`, 'See the details under Changes.'],
  },
  logN: 'Changes', log30: 'last 30 days', logHides: 'Records deleted', logList: 'Who changed what', logWhoL: 'Person', logAll: 'Everyone', logNone: 'No changes in the last 30 days.',
  logHint: 'Deletions, payments, approvals and other changes. New records are not listed here, because each record already keeps who made it.',
  logVerb: { deleted_at: 'deleted', DELETE: 'removed for good', paid: 'marked paid', approved_at: 'approved', pay_ok_at: 'cleared to pay', closed_at: 'closed', done_at: 'sent off', last_service_on: 'serviced', other: 'changed' },
  logThing: { paddy_purchases: 'a paddy purchase', milling_runs: 'a milling result', sales: 'a sale', stock_adjustments: 'a stock count', gate_visits: 'a truck', expenses: 'an expense', advances: 'an advance', orders: 'an order', cash_counts: 'a cash count', permits: 'a permit', tax_settings: 'the tax details', machines: 'a machine', mills: 'a mill', farmers: 'a farmer', buyers: 'a buyer', memberships: 'a team member', organizations: 'the company' },
  logField: { name: 'name', role: 'role', phone: 'phone', village: 'village', need_photo: 'photo rule', approve_over_rp: 'approval limit', milling_cost_per_kg: 'milling cost', byproduct_per_kg: 'by-products', hpp_per_kg: 'cost price', het_per_kg: 'top price', capacity_t_day: 'capacity', service_every_days: 'service schedule' },
};
