// "Try it with sample data": makes a separate sample company on the server, with two months of the sample mill (sample/) in it,
// so the app can be tried without typing anything. It never touches a real company.
import { api } from './api';
import { add, change, type Table } from './records';
import { COMPANY, MILLS, sampleSteps, type Step } from './sample';
import { uuid } from './sync';
import type { Id, Lang, OrgData } from './types';

const DAYS = 60;
const [FACTS] = MILLS;
const AT_ONCE = 200; // records in one request
/** What has to be there first comes first. */
const ORDER = ['farmers', 'buyers', 'machines', 'permits', 'stock_adjustments', 'advances', 'orders', 'gate_visits', 'paddy_purchases', 'milling_runs', 'quality_sheets', 'sales', 'expenses',
  'debts', 'plantings', 'toll_owners', 'toll_terms', 'toll_lots', 'toll_runs', 'toll_outs', 'toll_fees', 'drying_loads'] as const satisfies Table[];

/** The server stamps a payment with the time it is sent, so a record that was paid by now is sent as paid straight away. */
function paidAlready(steps: Step[]) {
  const paid = new Map(steps.filter((s) => s.change && s.row.paid).map((s) => [s.id, s.row]));
  return steps.filter((s) => !s.change || !paid.has(s.id)).map((s) => ({ ...s, row: { ...s.row, ...(s.change ? {} : paid.get(s.id)) } }));
}

export async function makeDemo(lang: Lang = 'id'): Promise<Id> {
  const { id: orgId }: { id: Id } = await api('company', { method: 'POST', body: { name: COMPANY[lang], mill: FACTS.name, capacity: FACTS.capacity } });
  const { mills: [mill], machines } = await api<OrgData>('sync', { query: { org: orgId } });
  const steps = paidAlready(sampleSteps({ orgId, millId: mill.id, facts: FACTS, now: Date.now(), days: DAYS, lang, newId: uuid }, machines));
  for (const table of ORDER) {
    const rows = steps.filter((s) => s.table === table && !s.change).map((s) => s.row);
    for (let i = 0; i < rows.length; i += AT_ONCE) await add(table, rows.slice(i, i + AT_ONCE));
  }
  for (const { table, id, row } of steps.filter((s) => s.change)) await change(table, id, row);
  // The server gives a cash count its own time too: only the last one, as the start of the cash box.
  const count = steps.findLast((s) => s.table === 'cash_counts')!;
  await add('cash_counts', count.row);
  return orgId;
}
