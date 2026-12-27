// English words for keeping watch: alerts and warning signs, approvals, cash counts, and who changed what.
import type { Fmt } from '../i18n';
import type { watch as id } from './id-watch';

const by = (g: { who?: string }) => (g.who ? ` Recorded by ${g.who === 'You' ? 'you' : g.who}.` : '');
const s = (k: number) => (k === 1 ? '' : 's');
const days = (k: number) => (k < 0 ? `${-k} day${s(-k)} late` : k === 0 ? 'today' : k === 1 ? 'tomorrow' : `in ${k} days`);

export const watch: typeof id = {
  needsT: 'Needs a look', allDone: 'Nothing needs a look.', checkedBtn: 'Checked', checkedAll: 'All checked', checkedT: 'Checked', checkBack: 'Put back', sigDoneOk: 'Marked as checked.',
  sigHint: 'An odd record is not proof of cheating. Check the record first, then ask the person kindly.',
  al: {
    loss: (a: any, f: Fmt) => [`${a.millName} loses ${f.rp(a.perKg)} on each kg of rice`, `Paddy was bought at ${f.rp(a.paddy)}, and the break-even is ${f.rp(a.breakEven)}.`],
    service: (a: any) => [`${a.machine}: service ${days(a.every - a.since)}`, `${a.millName}. Last serviced ${a.since} days ago, usually every ${a.every} days.`],
    serviceSoon: (a: any) => [`${a.machine}: service ${days(a.every - a.since)}`, `${a.millName}. Last serviced ${a.since} days ago, usually every ${a.every} days.`],
    truckWait: (a: any) => [`Truck ${a.plate} at ${a.millName}`, `Waiting for ${a.minutes >= 60 ? `${Math.floor(a.minutes / 60)} h ${a.minutes % 60 ? `${a.minutes % 60} min` : ''}` : `${a.minutes} min`}.`],
    negStock: (a: any) => [`Stock at ${a.millName} is below zero`, 'Maybe the opening stock was never filled in, or a purchase was not recorded.'],
    orderDue: (a: any, f: Fmt) => [`${a.buyerName ? `Order of ${a.buyerName}` : `Order of ${a.itemName.toLowerCase()}`}: ${days(a.days)}`, `${f.kg(a.leftKg)} of ${a.itemName.toLowerCase()} still to deliver.`],
    permit: (a: any) => [a.days < 0 ? `${a.name} has ended` : `${a.name} ends ${days(a.days)}`, `${a.millName ? a.millName + '. ' : ''}Renew it in time.`],
    yearly: (a: any) => [`Yearly tax return: ${days(a.days)}`, 'File it through Coretax at pajak.go.id, or ask a tax adviser.'],
    tax: (a: any, f: Fmt) => [`Tax of ${f.jt(a.total)}: ${days(a.days)}`, 'Pay by the 15th.'],
    cashNeg: (a: any, f: Fmt) => [`By the records the ${a.millName} cash box is below zero`, `${f.rp(a.short)} more cash went out than there was. Maybe something was really paid by transfer, or money that came in was not recorded.`],
    payNo: (a: any, f: Fmt) => [`Do not pay ${a.farmer} yet`, `${f.rp(a.amount)}. The owner’s reason: ${a.why}`],
    okWait: (a: any) => [`${a.count} record${s(a.count)} wait${a.count === 1 ? 's' : ''} for your yes`, 'Money going out above the limit you set.'],
  },
  sig: {
    cashShort: (g: any, f: Fmt) => [`${g.millName} cash box is ${f.rp(g.short)} short`, `Counted ${f.rp(g.counted)}, should be ${f.rp(g.expected)}.${by(g)}`],
    recountShort: (g: any, f: Fmt) => [`${f.kg(g.kg)} of ${g.itemName} missing at ${g.millName}`, `Found when the warehouse was counted.${by(g)}`],
    yieldDrop: (g: any, f: Fmt) => [`${f.pct(g.yield)} yield at ${g.millName}, usually ${f.pct(g.usual)}`, `About ${f.kg(g.lostKg)} less rice than usual.${by(g)}`],
    priceHigh: (g: any, f: Fmt) => [`${g.farmer}’s paddy bought at ${f.rp(g.price)}, usually ${f.rp(g.usual)}`, `${f.jt(g.extraRp)} more than usual.${by(g)}`],
    twice: (g: any, f: Fmt) => [`${g.farmer} recorded twice, ${f.kg(g.kg)}`, `The same weight on the same day. It may have been paid twice.${by(g)}`],
    night: (g: any) => [`${g.count} money record${s(g.count)} at night`, `Between 22:00 and 05:00.${by(g)}`],
    manyHides: (g: any) => [`${g.count} records deleted this week`, g.who ? `All by ${g.who === 'You' ? 'you' : g.who}.` : 'All by one person.'],
  },
  needT: {
    loss: 'Losing money', service: 'Machine due for service', serviceSoon: 'Machine needs service soon', truckWait: 'Truck waiting long', negStock: 'Stock does not add up', orderDue: 'Order to deliver', permit: 'Permit ends', yearly: 'Tax return', tax: 'Tax to pay', cashNeg: 'Cash does not add up', payNo: 'The owner said not to pay', okWait: 'Waiting for your yes',
    cashShort: 'Cash is short', recountShort: 'Stock is missing', yieldDrop: 'Less rice than usual', priceHigh: 'Expensive paddy', twice: 'Maybe recorded twice', night: 'Records at night', manyHides: 'Many records deleted',
  },
  needN: {
    loss: (n) => `${n} mills losing money`, service: (n) => `${n} machines due for service`, serviceSoon: (n) => `${n} machines need service soon`, truckWait: (n) => `${n} trucks waiting long`, negStock: (n) => `Stock at ${n} mills does not add up`, orderDue: (n) => `${n} orders to deliver`,
    permit: (n) => `${n} permits end`, yearly: () => 'Tax return', tax: () => 'Tax to pay', okWait: () => 'Waiting for your yes', cashNeg: (n) => `Cash does not add up at ${n} mills`, payNo: (n) => `The owner said not to pay, ${n} receipts`, cashShort: (n) => `Cash is short at ${n} mills`, recountShort: (n) => `Stock missing ${n} times`, yieldDrop: (n) => `Less rice than usual, ${n} times`,
    priceHigh: (n) => `${n} expensive paddy purchases`, twice: (n) => `${n} purchases maybe recorded twice`, night: (n) => `Records at night, ${n} times`, manyHides: (n) => `${n} people deleted many records`,
  },
  doIt: {
    loss: 'Work out the price', service: 'Serviced', serviceSoon: 'Serviced', truckWait: 'Weigh', negStock: 'Count stock', orderDue: 'Record a delivery', permit: 'Renew', yearly: 'See tax', tax: 'See tax', okWait: 'Look and decide', cashNeg: 'See the cash box', payNo: 'See the record',
    cashShort: 'See the count', recountShort: 'See the count', yieldDrop: 'See the record', priceHigh: 'See the record', twice: 'See the record', night: 'See records', manyHides: 'See what was deleted',
  },

  okWaitOwner: 'Waits for the owner’s yes', okYes: 'Approve', okPayYes: 'Clear to pay', okNo: 'Refuse', okPayNo: 'Do not pay', okSaidYes: 'Approved', okSaidNo: 'Refused', okNoPayDone: 'Recorded. It is not paid until you say yes.',
  okRefusedT: 'Not to be paid yet', okWaitYou: 'Waiting for your yes', okWaitHim: 'Waiting for the owner’s yes', okNoQ: (x) => `Refuse ${x}?`, okNoS: 'The record is deleted too.', okDone: 'Approved.', okRefused: 'Refused and deleted.', okBy: (w) => `by ${w === 'You' ? 'you' : w}`,
  okAdv: 'Advances', okExp: 'Expenses', okPay: 'Paying farmers', okNone: 'Nothing is waiting.', seeRecord: 'See the record',
  priceOff: (x, off) => (off === 0 ? `${x}/kg, the same as usual` : `${x}/kg, ${Math.abs(off)}% ${off > 0 ? 'above' : 'below'} usual`),
  okLimitT: 'Limit for money going out', okLimitL: 'Needs your yes above (Rp)', okLimitHint: 'Advances, expenses and payments to farmers above this wait for your yes. Leave it empty if you do not need it.',
  okLimitNow: (x) => `Money going out above ${x} waits for the owner.`, okLimitNone: 'There is no limit yet, so all money going out is recorded at once.', okLimitEdit: 'Change the limit', okSent: 'Recorded. It waits for the owner’s yes.', needsOkErr: 'A payment above the limit needs the owner’s yes first.',
  photoRule: 'Scale photo required', photoOn: 'Purchases without a photo are refused', photoOff: 'Not required',

  cashNow: 'Should be there now', cashLastWas: (x, when) => `Last counted ${x}, ${when}.`, cashLast: 'Last count', cashNone: 'Never counted yet.', cashAll: 'All counts', cashCountL: 'Cash in the box now (Rp)', cashHint: 'Count all the cash in the box and type the amount. After saving, the app shows whether it is right.',
  cashHow: 'What should be there: the last count, plus cash that came in, minus cash that went out. Bank transfers do not count.', cashSavedS: 'Count saved.', cashFirst: 'first count', cashExact: 'exact', cashNear: (x) => `off by ${x}`, cashShortL: (x) => `${x} short`, cashOverL: (x) => `${x} over`,
  cashShouldL: 'Should be there', cashCountedL: 'Counted', cashDiffL: 'Result',
  cashParts: { opening: 'Last count', sales: 'Paid by buyers', repaid: 'Advances paid back', paddy: 'Paid to farmers', expenses: 'Expenses', advances: 'Advances given' },

  someone: 'someone', logWhoL: 'Who', logAll: 'Everyone', logNone: 'No changes in this time.', logHint: 'New records are not listed here. Open a record to see who made it.', logFixed: 'corrected', logFrom: (name, a, b) => `${name.toLowerCase()} ${a} is now ${b}`,
  logVerb: { deleted_at: 'deleted', DELETE: 'removed', part: 'recorded a payment for', paid: 'marked as paid', approved_at: 'approved', pay_ok_at: 'cleared to pay', pay_no_why: 'said not to pay', closed_at: 'finished', done_at: 'sent off', last_service_on: 'serviced', other: 'changed' },
  logBack: { deleted_at: 'brought back', paid: 'took back the payment of', approved_at: 'took back the yes to', pay_ok_at: 'took back the yes to pay', pay_no_why: 'took back the no to pay' },
  logThing: { paddy_purchases: 'a paddy purchase', milling_runs: 'a milling result', sales: 'a sale', stock_adjustments: 'a stock count', gate_visits: 'a truck', expenses: 'an expense', advances: 'an advance', orders: 'an order', cash_counts: 'a cash count', permits: 'a permit', payments: 'a payment', tax_settings: 'the tax details', machines: 'a machine', mills: 'a mill', farmers: 'a farmer', buyers: 'a buyer', memberships: 'a team member', organizations: 'the company' },
  logField: { name: 'name', role: 'job', phone: 'phone number', village: 'village', need_photo: 'photo rule', approve_over_rp: 'limit for money going out', milling_cost_per_kg: 'milling cost', byproduct_per_kg: 'by-products', hpp_per_kg: 'HPP', het_per_kg: 'HET', capacity_t_day: 'capacity', service_every_days: 'service schedule' },
};
