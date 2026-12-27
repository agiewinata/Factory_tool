// English words for recording: the steps, a record that was opened, paying, and the forms.
import type { record as id } from './id-record';

export const record: typeof id = {
  addT: 'Record what?', addMore: 'Something else: expense, advance, cash, stock',
  addKinds: {
    truck: ['Truck in', 'A truck waiting at the gate'], buy: ['Buy paddy', 'Weigh paddy from a farmer'], mill: ['Milling result', 'The rice that came out of the paddy'], sell: ['Sell', 'A delivery to a buyer'],
    expense: ['Record an expense', ''], advance: ['Give an advance', ''], order: ['Record an order', ''], cash: ['Count the cash', ''], stock: ['Count stock', ''],
  },
  stepOf: (k, n) => `step ${k} of ${n}`, next: 'Next', which: 'Which mill?', who: 'Which farmer?', whoMaybe: 'Which farmer? (can be left empty)', toWho: 'Which buyer?', whatItem: 'Selling what?',
  fromTruck: 'Trucks waiting', plate: 'Number plate', typeName: 'Find or type a name', newName: (x) => `“${x}”`, newPerson: 'New person, not in the list yet', maybeMeant: 'Maybe you mean this one', pickName: 'Pick the name in the list, or pick “New person”.', mixed: 'Mixed, or not sure', phoneL: 'Phone number', phoneHint: 'To send receipts on WhatsApp. Ask the person first.', phoneBad: 'This phone number is not complete, for example 0812 3456 7890.', villageL: 'Village',
  weight: 'How heavy is it?', moistQ: 'What is the moisture?', paddyKgQ: 'How much paddy was milled?', riceKgQ: 'How much rice came out?', priceQ: 'What is the price per kg?',
  priceOld: 'The last price. Type to change it.', priceOrder: 'The price in the order. Type to change it.', forThisOrder: (kg) => `${kg} of this order is left. Type what goes now.`, usually: 'usually', inStock: (kg) => `${kg} in the warehouse`, eraseKey: 'Erase one digit',
  check: 'Check first. Is this right?', changeIt: 'Change', saved: 'Saved', saveAnyway: 'It is right, save',
  weightL: 'Weight', grossL: 'Gross weight', deductionL: 'Deduction', netL: 'Net weight', moistL: 'Moisture', priceL: 'Price per kg', paddyKg: 'Paddy milled', riceKg: 'Rice out', itemL: 'Item', overCost: 'Above what it cost', underCost: 'Below what it cost', usualYield: 'Usual at this mill',
  deduction: 'Deduction (kg)', broken: 'Small broken rice (kg)', bran: 'Bran (kg)', husk: 'Husk (kg)', headRice: 'Head rice (%)', addByproducts: 'Add broken rice, bran and husk',
  advTakeL: 'Take off for the advance (Rp)', advLeftOf: (x) => `${x} of the advance is left.`, forOrder: 'For order', noOrder: 'Not for an order', stillKg: (kg) => `${kg} kg to go`,
  paidNowBuyQ: 'Paid the farmer already?', paidNowSellQ: 'Has the buyer paid already?', notYet: 'Not yet',
  photoBtn: 'Scale photo', photoTake: 'Take a photo of the scale', photoTakeMust: 'Photo of the scale first (required)', photoAgain: 'Retake photo', photoSee: 'See the scale photo',
  photoNeed: 'This mill needs a photo of the scale. Take it first.', photoNotYet: 'The scale photo has not been sent yet. Try again when there is signal.', photoErr: 'The photo could not be opened. Try again.', photoBy: (w) => `Weighed and photographed by ${w}.`,

  stockLow: 'There is not that much in the warehouse. Check the weight, or count the stock first.', riceMore: 'Rice cannot be more than the paddy.', plateNeeded: 'Fill in the number plate first.', moistBad: 'Moisture must be between 0 and 40%.',
  deductionBad: 'The deduction must be less than the weight.', outMoreThanIn: 'Rice, broken rice, bran and husk cannot add up to more than the paddy.', headBad: 'Head rice must be between 0 and 100%.',
  oddTwice: (kg) => `This farmer is already recorded today with the same weight, ${kg} kg. Recorded twice?`, oddWeight: (kg) => `${kg} kg at once is a lot. One digit too many?`,
  oddMoist: (x) => `${x}% moisture is unusual.`, oddPrice: (x, usual) => `${x} per kg is far from the usual ${usual}.`, oddStock: (kg) => `By the records there is only ${kg} of paddy in the warehouse. One digit too many, or a purchase that was not recorded?`, oddOrder: (kg) => `This is ${kg} more than what is left of the order.`,
  oddYield: (x) => `A yield of ${x} is hardly possible. Check the weight of the paddy and the rice.`,

  savedMsg: {
    truck: (x) => `Truck ${x.plate} is waiting at ${x.mill}.`,
    buy: (x, f) => `${f.kg(x.kg)} of paddy from ${x.who} went into ${x.mill}.`,
    mill: (x, f) => `${f.kg(x.kg)} of rice at ${x.mill}, ${f.pct(x.y)} yield.`,
    sell: (x, f) => `${f.kg(x.kg)} for ${x.who}, from ${x.mill}.`,
  },
  orderRest: (kg) => `${kg} of this order is still to go.`, orderFull: 'This order is complete.',
  unpaidNow: 'Not paid yet. It is under Payments.', unpaidWaits: (x) => `Above ${x}, so it waits for the owner’s yes before it is paid.`, unpaidBoss: 'The owner or manager pays the farmer.', weighNow: 'Weigh it now', doneBtn: 'Done',
  again: { truck: 'Next truck', buy: 'Buy more', mill: 'Record another', sell: 'Sell more' },
  sendWa: 'Send receipt on WhatsApp', printR: 'Print receipt', printed: 'Receipt sent to the printer.', printNoWrite: 'This printer cannot take receipts. Try another Bluetooth thermal printer.', printFail: 'Could not print. Check that the printer and Bluetooth are on, then try again.',

  recordT: { paddy_purchases: 'Paddy purchase', milling_runs: 'Milling result', sales: 'Sale', expenses: 'Expense', advances: 'Advance', orders: 'Order', cash_counts: 'Cash count', stock_adjustments: 'Stock count' },
  evTruck: 'truck arrived', fromPaddy: (kg) => `from ${kg} kg of paddy`, statusL: 'Status', howL: 'Paid with', writtenL: 'Recorded', fixedBy: (byWho) => `corrected ${byWho}`, orderedL: 'Ordered', deliveredL: 'Delivered', leftKgL: 'Still to deliver', dueShort: 'Deliver by', changedByL: 'Changed by',
  fixBtn: 'Put it right', fixT: 'Put it right', fixed: 'Put right.', wrongAsk: 'Something wrong? Ask the owner or manager to put it right.',
  paidLocked: 'The numbers are locked because it was paid. If a number is wrong: press “It was not paid after all”, then put it right, then record the payment again.', partLocked: 'The numbers are locked because part of it was paid. If a number is wrong: delete the payment above first, then put it right.',
  hide: 'Delete', hideQ: (x) => `Delete ${x}?`, hideS: 'Stock and profit are worked out again.', hideCashS: 'The cash box is worked out again.', hideOrderS: 'Sales that were already recorded stay.', hidden: 'Record deleted.',
  deliverBtn: 'Record a delivery', closeOrder: 'Order finished', closeQ: 'Is this order finished?', closeS: (kg) => `The ${kg} that is left will not be delivered any more.`, closed: 'Order finished.', cancelOrder: 'Cancel the order',
  dropQ: 'Throw this away?', dropS: 'What you typed will be lost.', dropYes: 'Throw away', dropNo: 'Keep typing',

  payFarmer: 'Pay the farmer', getPaid: 'Buyer has paid', receiptsL: 'For', oldestFirst: 'the oldest is settled first', payHowMuch: 'How much is paid? (Rp)', getHowMuch: 'How much came in? (Rp)', payHowQ: 'Paid with what?', getHowQ: 'How did it come in?', advHowQ: 'Given how?',
  restStays: (x) => `The other ${x} stays open.`, payTooMuch: (x) => `At most ${x}.`, paidOk: 'Paid.', paidPartOk: (x) => `Recorded. ${x} is left.`,
  paidPart: 'Paid', payNow: (x) => `Pay ${x}`, getNow: (x) => `Take in ${x}`, payHowFirst: 'Pick first: cash or transfer.', cashTooLow: 'By the records there is not that much cash in the box. Is it really cash?',
  payLeftNo: (k) => `${k} other ${k === 1 ? 'receipt is' : 'receipts are'} left out, because you said not to pay yet.`, saidNoErr: 'The owner said not to pay this yet. Open the record, and press “Clear to pay” if it may be paid now.',
  payLeftOut: (k) => `${k} other receipt${k === 1 ? ' is' : 's are'} not in it, because the owner has not said yes.`, unpayLast: (x) => `The last ${x} was not paid after all`, hidePart: 'Delete payment', hidePartQ: (x) => `Delete the payment of ${x}?`, hidePartS: 'That much of the receipt is open again.', unpayBtn: 'It was not paid after all', unpaidOk: 'Recorded as not paid.', payNeedsOk: 'Above the limit. The owner has to approve it first.', paySaidNo: 'The owner does not want this paid yet. The reason is above.', payNo: 'Do not pay yet', payNoWhy: 'The owner’s reason', payNoWhyQ: 'Why should it not be paid?', payNoWhyS: 'The clerk and the manager read this on the record. You can still say yes later.',

  formT: {
    expense: 'Record an expense', advance: 'Give an advance', repay: 'Advance paid back', cash: 'Count the cash', stock: 'Count stock', order: 'Record an order', farmer: 'Farmer details', buyer: 'Buyer details',
    member: 'Team member', invite: 'Add a person', company: 'Company name', newmill: 'Add a mill', refuse: 'Do not pay yet',
  },
  anyMill: 'No particular mill', advHint: 'It is taken off this farmer’s next paddy purchase by itself.', repayQ: 'How much is paid back? (Rp)', repayBad: 'That is more than the advance that is left.', repaid: 'Repayment recorded.',
  kgOrdered: 'How many kg?', dueOn: 'Deliver by',
};
