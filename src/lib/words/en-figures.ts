// English words for the profit calendar, the weather and the accounting page.
import type { figures as words } from './id-figures.ts';

export const figures: typeof words = {
  cal: 'Profit calendar', spanL: 'How long', spans: { week: 'Week', month: 'Month', quarter: '3 months', half: '6 months', year: 'Year' },
  spansBefore: { week: 'week', month: 'month', quarter: '3 months', half: '6 months', year: 'year' },
  calBack: 'Earlier', calNext: 'Later', calN: (a: number, b: number) => `${a} of ${b} milling days made a profit`, calMore: (x: string) => `${x} more`, calLess: (x: string) => `${x} less`,
  calThan: (span: string, running: boolean) => `than ${running ? 'on the same day in ' : ''}the ${span} before`, calNone: 'Nothing was milled in this time.', calNoSignal: 'Older numbers need signal.', calUnit: 'in millions of rupiah',
  calHow: 'Profit counts the rice that was milled that day, at the average prices of 30 days.', riceSold: 'Rice sold', loss: 'Loss', noMill: 'no milling',
  weather: 'Drying weather', wxNoLoc: 'Fill in the mill location in Settings to see the weather.', wxErr: 'The weather cannot be loaded right now.', wxSource: 'Forecast by Open-Meteo',
  wxDryUntil: (to: string) => `Sun-dry until ${to}`, wxDryFrom: (from: string, to: string) => `Sun-dry from ${from} to ${to}`, wxNoDry: 'Not dry enough, use the dryer', wxDry: 'Time to sun-dry', wxWet: 'Chance of rain', wxRain: 'Rain',
  wxFeels: 'Feels like', wxHumid: 'Humidity', wxWind: 'Wind', kmh: 'km/h',
  skies: { sun: 'Clear', cloudy: 'Partly cloudy', cloud: 'Cloudy', fog: 'Fog', rain: 'Rain', storm: 'Thunderstorm' },
  periodL: 'Period', wholeYear: 'Whole year', pYear: 'Whole year', sentLater: (when: string) => `sent ${when}`,
  bookProfit: 'Profit and loss', bookMoney: 'Money in and out', bookMonths: 'By month', bookMonth: 'Month',
  bookRice: 'Rice sold', bookOther: 'Broken rice, bran and husk sold', bookToll: 'Milling fees', bookIncome: 'Income', bookPaddy: 'Paddy for the rice that was sold', bookNoPrice: 'no price or yield yet', bookCosts: 'Costs', bookNet: 'Net profit',
  bookWhy: 'Profit here counts the rice that was sold. The profit calendar counts the rice that was milled, so the two differ in a month when the stock of rice grows or shrinks.',
  bookIn: 'Money in', bookOut: 'Money out', bookLeft: 'Difference', bookCash: 'Money in − out',
  moneyNames: { sales: 'Paid by buyers', repaid: 'Advances paid back', paddy: 'Paid to farmers', expenses: 'Expenses', advances: 'Advances given', toll: 'Milling fees', oldIn: 'Old bills paid', oldOut: 'Old debts to farmers paid' },
  bookMoneyWhy: 'Only what was really paid, in cash and by transfer, in the month it was paid.', bookAdvice: 'Simple bookkeeping from the records in the app. For tax returns, check with an accountant.',
};
