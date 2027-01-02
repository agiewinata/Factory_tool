// English words for jasa giling (milling somebody else's paddy) and the quality sheet of a batch.
import type { toll as id } from './id-toll';

export const toll: typeof id = {
  tollOpen: 'Paddy kept for others', tollOpenN: (k: number) => `${k} lots open`, tollBack: 'Rice to give back', tollFeeLeft: (x: string) => `${x} of fees unpaid`,
  tollRunning: 'Open', tollNone: 'No open lots.', tollDone: 'Finished', tollApart: 'Paddy and rice of others stay out of the mill\'s own stock and profit. Only the milling fee counts as income.',
  tollAdd: 'Take in paddy for somebody', tollOwner: 'Whose paddy', tollOwners: 'Paddy owners', ownerKind: 'Kind of owner', tollSave: 'Save this lot', sacksL: 'Number of sacks', docL: 'Delivery note or order no.', moistL: 'Moisture (%)',
  ownerKinds: { farmer: 'Farmer', trader: 'Trader', bulog: 'Bulog', other: 'Other' },
  lotStates: { terms: 'Set the fee first', mill: 'Not milled yet', hand: 'Hand over the rice', pay: 'Fee not paid yet', done: 'Finished' },
  lotIn: 'Paddy in', lotDried: 'Water lost in the dryer', lotMilled: 'Milled', lotRice: 'Rice out', lotLeft: 'Paddy not milled yet', lotDue: 'Rice for the owner', lotHanded: 'Handed over', lotHere: 'Still to hand over', lotFee: 'Milling fee', lotPaid: 'Paid', lotOpen: 'Fee still to pay', lotKept: 'Rice for the mill',
  lotHistory: 'Records of this lot', lotReceived: 'Paddy received', lotHandedTo: (who: string) => `taken by ${who}`, lotPaidHow: 'Fee paid', lotClose: 'Close this lot', lotCloseQ: 'Close this lot? What was not handed over or paid is not counted any more.', lotClosed: 'Lot closed.', lotGone: 'This lot is not there any more.',
  doL: 'Record', doMill: 'Milling result', doHand: 'Hand over', doPay: 'Pay the fee', paddyMilled: 'Paddy milled (kg)', riceOut: 'Rice out (kg)', handWhat: 'What is handed over', handTo: 'Taken by', handSave: 'Save the handover', paySave: 'Save the payment',
  terms: 'What was agreed', termsNone: 'Nothing agreed yet', termsSet: 'Set what was agreed', termsNew: 'Change what was agreed', termsHint: 'For the next lots. Lots that are already in keep the old terms.', termsFirst: 'For this lot and the next ones.',
  feeHow: 'The fee goes by', feeHows: { paddy: 'Rupiah per kg of paddy', rice: 'Rupiah per kg of rice', share: 'A share of the rice' },
  feeRp: 'Fee (Rp per kg)', feePct: 'Share of the mill (% of the rice)', ricePct: 'Rice promised (kg from 100 kg of paddy)', ricePctHint: 'Leave empty when the rice that really came out goes back.',
  extrasL: 'Bran, broken rice and husk go to', extras: { mill: 'The mill', owner: 'The paddy owner' },
  termsLine: (x) => [{ paddy: `${x.fee} per kg of paddy`, rice: `${x.fee} per kg of rice`, share: `the mill keeps ${x.fee} of the rice` }[x.how], x.rice && `${x.rice} of rice goes back`, `bran for the ${x.extras === 'mill' ? 'mill' : 'owner'}`].filter(Boolean).join(', '),
  tollTooMuch: 'More than what is left of this lot.', tollPaidMuch: 'More than what is left of the fee.', tollNoTerms: 'The fee was not agreed yet. Ask the owner or a manager to set it first.', takenNeeded: 'Type who took it.',
  sendIn: 'Send the receipt', sendOut: 'Send proof of the handover', moreOf: 'See all their lots', ownerLots: 'Their lots', ownerSame: 'There is already an owner with that name.', ownerBack: 'Rice given back',
  qMeasured: 'Measured', qMeasuredS: (a: number, b: number) => `${a} of ${b} batches`, qPremium: 'Within the premium limits', qPremiumS: 'of what was measured', qTodo: 'Not measured yet', qTodoNone: 'Every batch was measured.', qSheets: 'Quality sheets', qSheetsNone: 'No quality sheets yet.', qMeasure: 'Measure',
  qMeasureT: 'Measure the quality', qBatch: 'Batch', qToll: 'for others', qRice: (x: string) => `${x} of rice`,
  measures: { water_pct: 'Moisture (%)', broken_pct: 'Broken grains (%)', menir_pct: 'Small bits, menir (%)', polish_pct: 'Degree of polish (%)', other_pct: 'Other grains: yellow, damaged, chalky, red (%)', paddy_grains: 'Paddy grains (per 100 g)', dirt_pct: 'Foreign matter (%)' },
  qMore: 'More measures (may stay empty)', qSave: 'Save the quality sheet', qNo: 'Number', qValue: 'Measured', qAtMost: (x: string) => `max. ${x}`, qAtLeast: (x: string) => `min. ${x}`, qNotMeasured: 'not measured',
  grades: { premium: 'Within the premium limits', medium: 'Within the medium limits', none: 'Outside the medium limits' }, gradesShort: { premium: 'Premium', medium: 'Medium', none: 'Outside' },
  qHow: 'Measured by the mill itself and compared with the limits in Indonesia\'s National Food Agency Regulation No. 2 of 2023. This sheet is not a certificate.', qPartly: 'Only what was filled in is compared.', qTooMuch: 'What keeps it from a better class',
  qPrint: 'Print the sheet', qSend: 'Send to a buyer', qPhoto: 'Photo of the rice', qPhotoTake: 'Take a photo of the rice', qSold: (kg: string, k: number) => `${kg} sold to ${k} ${k === 1 ? 'buyer' : 'buyers'}`, qGone: 'This sheet is not there any more.', qSheetFor: 'Quality sheet (may stay empty)', qNoSheet: 'No quality sheet', qTitle: 'Rice quality sheet', qMade: 'Milled', qChecked: 'Measured by',
};
