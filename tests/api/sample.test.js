// "Try it with sample data" on the real server: the sample mill goes in through the API, and every rule of the database accepts it.
// Needs the app and a database (see api-help.js). Run: npm run test:api
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/ts-hooks.js';
import { finish, someone, sql, today } from './api-help.js';

const { answerWith } = await import('../../src/lib/api.ts');
const { makeDemo } = await import('../../src/lib/demo.ts');
const M = await import('../../src/lib/model.ts');
after(finish);

/** Everything one person may see of a company, page after page. */
async function everything(person, org) {
  const { data } = await person.sync(org);
  for (let { more } = data; Object.keys(more).length;) {
    const { data: next } = await person.sync(org, undefined, more);
    for (const key of Object.keys(more)) data[key].push(...next[key]);
    more = next.more;
  }
  return data;
}

test('the sample mill goes into a real database, adds up there, and an operator sees the same stock', async () => {
  const owner = await someone('contoh'), operator = await someone('operator');
  await sql('update public.app_settings set anyone_can_create_company = true');
  answerWith(async (path, { method = 'GET', query = {}, body }) => {
    const given = Object.entries(query).filter(([, value]) => value !== undefined);
    const { status, data } = await owner.ask(method, `/api/${path}?${new URLSearchParams(given)}`, body);
    assert.equal(status, 200, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  });
  const org = await makeDemo('en'), data = await everything(owner, org), [mill] = data.mills;
  const { stock, margin, terms } = M.millSnapshot(data, mill);
  assert.ok(stock.paddy > 5000 && stock.rice > 2000 && Object.values(stock).every((kg) => kg >= 0), JSON.stringify(stock));
  assert.ok(terms.procReal && margin > 100 && margin < 450, `profit per kg ${margin}`);
  assert.ok([...data.buys, ...data.sales, ...data.runs].every((r) => Date.parse(r.created_at) <= Date.now()));
  assert.ok(data.buys.some((r) => r.replaces) && data.orders.length === 4 && data.expenses.every((r) => r.spent_on <= today()));
  // Paddy of others, the dryer, quality sheets, harvests and a buyer who is late came along, and the database worked out the same as the app.
  const lots = M.lotRows(data), buyers = M.buyerRows(data, [mill.id]);
  assert.ok(lots.length >= 7 && data.drying.length > 40 && data.sheets.length > 100 && data.plantings.length && data.debts.length === 1);
  for (const lot of lots) assert.equal(!!lot.settled_at, lot.state === 'done', `${lot.code} is ${lot.state}`);
  assert.ok(buyers.some((b) => b.lateRp > 0) && buyers.every((b) => !b.over) && data.sales.some((s) => s.due_on && s.sheet_id));
  assert.equal((await owner.post('/api/team', { org_id: org, email: operator.email, role: 'operator', mill_id: mill.id })).status, 200);
  const seen = await everything(operator, org);
  assert.deepEqual([M.millSnapshot(seen, mill).stock, seen.buys, seen.sales], [stock, [], []]);
});
