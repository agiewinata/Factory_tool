// English words for cash or transfer, counting stock, a price that looks wrong, and putting a saved record right.
import type { record as id } from './id-record';

export const record: typeof id = {
  howL: 'Cash or transfer', hows: { cash: 'Cash', transfer: 'Transfer' }, payHow: 'How was it paid?',
  paidCash: 'Paid, cash', paidTransfer: 'Paid, transfer',
  stockThere: 'What is there now (kg)',
  stockKnown: (kg) => `The records say: ${kg}`, stockDiff: (kg) => `Difference with the records: ${kg}`,
  stockSame: 'It matches the records. Nothing changed.', stockSaved: 'Stock now matches your count.',
  oddPrice: (x) => `${x} per kg, is that right?`, oddPriceS: (usual) => `Usually it is about ${usual}. Maybe there is one digit too many or too few.`,
  changePrice: 'Change the price', saveAnyway: 'The price is right, save', changeIt: 'Change',
  fix: 'Correct', fixT: 'Correct a record', fixS: 'Change what is wrong, then save. This record replaces the old one, with the same date.',
  fixSave: 'Save the correction', fixHide: 'Delete this record', fixPaid: 'Payment',
  logFixed: 'corrected', logFrom: (before) => `Before: ${before}`,
};
