// English words for all mills together, farmers, warnings and reports that people write, and documents.
import type { desk as words } from './id-desk.ts';

export const desk: typeof words = {
  openMillL: 'Open mill', perDay: (t: string) => `${t} t / day`, markedDone: 'Marked done.', andMore: (k: number) => `and ${k} more.`,
  farmersT: 'All farmers', farmersL: 'Farmers', farmersSold: (k: number) => `${k} sold paddy here`, farmersKg: 'Paddy from farmers', farmersNone: 'No farmers yet. Add them below, or type a name while buying paddy.',
  farmerFind: 'Find a name, village or phone number', farmerNoMatch: 'No farmer matches.', farmerAdd: 'Add a farmer', farmerEdit: 'Change their details', farmerName: 'Name of the farmer', farmerVillage: 'Village (can stay empty)', farmerSame: 'There is already a farmer with that name.',
  farmerNew: 'never sold here', loadsN: (k: number) => `sold ${k} ${k === 1 ? 'time' : 'times'}`, farmerToPay: 'Not paid yet', farmerSold: 'Paddy sold here', farmerWorth: 'Worth', farmerBuys: 'Latest purchases', farmerNoBuys: 'No purchases in the last 90 days.',
  farmerNoDetails: 'No village or phone number yet.', farmerWrite: 'Write on WhatsApp',
  topics: { machine: 'Machine', stock: 'Stock', farmer: 'Farmer', people: 'Staff', other: 'Something else' },
  urgentL: 'Urgent', urgentW: 'urgent', wordsNeeded: 'Write something first.', noticesDone: 'Done', doneBy: (who: string, when: string) => `done${who ? ` by ${who}` : ''}, ${when}`,
  warnNew: 'Write a warning', warnWhat: 'What should people look out for?', warnDue: 'No later than (can stay empty)', warnHint: 'Everyone at this mill sees it, until someone marks it as done.', warnSave: 'Put up the warning', warningSaved: 'Warning put up.',
  reportNew: 'Report to the owner', reportTopic: 'What is it about', reportWhat: 'What happened?', reportHint: 'Only the owner and you can read it.', reportSend: 'Send report', reportSent: 'Report sent to the owner.',
  reportsOpen: 'Not done yet', reportsNone: 'No reports are waiting.', reportsOwner: 'What your staff reported. They see your answer.',
  answer: 'Answer', answerAgain: 'Change the answer', answerSend: 'Send answer', answerOf: 'The owner’s answer', photoL: 'Photo (can stay empty)',
  document: 'Document', docAdd: 'Attach a document', docSending: 'Sending…', docSaved: 'Document saved.', fileKind: 'Pick a PDF or a photo.', fileBig: 'That file is too big. The most is 4 MB.',
};
