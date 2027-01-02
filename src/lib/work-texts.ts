// What goes to an owner of paddy, a buyer or a printer as text: the receipt of a lot, the handover, a quality sheet and a reminder to pay.
import { clock, MEASURES, type BuyerRow, type LotRow, type SheetRow } from './model';
import type { App } from './store';
import type { TollOut } from './types';

const head = ({ company, V, f }: App, title: string, at: string) => [`*${title}*`, `${company} · ${V.mill.name}`, `${f.dateOf(at)}, ${clock(at)}`, ''];

export function lotText(app: App, lot: LotRow): string {
  const { t, f } = app;
  return [...head(app, t('lotReceived'), lot.created_at), `${t('tollOwner')}: ${lot.who}`, ...(lot.code ? [`No: ${lot.code}`] : []), `*${t('lotIn')}: ${f.kilos(Number(lot.paddy_kg))}*`,
    ...(lot.moisture_pct ? [`${t('moistL').replace(' (%)', '')}: ${f.pct(Number(lot.moisture_pct))}`] : []), ...(lot.sacks ? [`${t('sacksL')}: ${lot.sacks}`] : []), ...(lot.doc_no ? [`${t('docL')}: ${lot.doc_no}`] : []),
    ...(lot.terms ? [`${t('terms')}: ${termsText(app, lot.terms)}`] : [])].join('\n');
}
export function outText(app: App, lot: LotRow, out: TollOut): string {
  const { t, f } = app;
  return [...head(app, t('doHand'), out.created_at), `${t('tollOwner')}: ${lot.who}`, ...(lot.code ? [`No: ${lot.code}`] : []), `*${t('items')[out.item]}: ${f.kilos(Number(out.kg))}*`, `${t('handTo')}: ${out.taken_by}`,
    `${t('lotHere')}: ${f.kilos(lot.left.rice)}`, ...(lot.feeLeft ? [`${t('lotOpen')}: ${f.rp(lot.feeLeft)}`] : [])].join('\n');
}
export function termsText({ t, f }: App, x: NonNullable<LotRow['terms']>): string {
  return t('termsLine')({ how: x.fee_how, fee: x.fee_how === 'share' ? f.pct(Number(x.fee_pct)) : f.rp(Number(x.fee_rp)), rice: x.rice_pct ? f.pct(Number(x.rice_pct)) : null, extras: x.extras });
}
/** "Kadar air (%)" and 13.4: [name, "13,4%"]. */
export const measured = ({ t, f }: App, key: SheetRow['checks'][number]['key'], value: number): [string, string] =>
  [t('measures')[key].replace(/ \([^)]*\)$/, ''), key === 'paddy_grains' ? String(value) : key === 'dirt_pct' ? `${f.fmt(value, 2)}%` : f.pct(value)];
export function sheetText(app: App, sheet: SheetRow): string {
  const { t } = app;
  return [...head(app, t('qTitle'), sheet.created_at), ...(sheet.code ? [`No: ${sheet.code}`] : []), ...MEASURES.flatMap((k) => (sheet[k] == null ? [] : [measured(app, k, Number(sheet[k])).join(': ')])),
    `*${t('grades')[sheet.grade ?? 'none']}*`, '', t('qHow')].join('\n');
}
const MOST_BILLS = 8;
export function reminderText({ t, f, V }: App, b: BuyerRow): string {
  const late = b.bills.filter((x) => (x.late ?? 0) > 0), bills = late.length ? late : b.bills;
  return t('reminder')({
    who: b.name, mill: V.mill.name, late: late.length > 0, more: Math.max(0, bills.length - MOST_BILLS), total: f.rp(bills.reduce((a, x) => a + x.payable, 0)),
    bills: bills.slice(0, MOST_BILLS).map((x) => ({ day: f.dateOf(x.created_at), rp: f.rp(x.payable), late: x.late })),
  });
}
