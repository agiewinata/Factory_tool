// Tests for what each mill has of its own: its data, warnings and reports, farmers, the books, the periods of the calendar, and the weather.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/ts-hooks.js';

const M = await import('../../src/lib/model.ts');
const { nextHours, readWeather } = await import('../../src/lib/weather.ts');

const NOW = Date.parse('2026-12-23T07:00:00Z'), DAY = 864e5; // 14:00 in Jakarta
const ago = (days) => new Date(NOW - days * DAY).toISOString();
const empty = { mills: [], farmers: [], buyers: [], members: [], stock: [], machines: [], expenses: [], advances: [], advBal: [], orders: [], orderStatus: [], cash: [], adj: [], permits: [], notices: [], files: [], gate: [], buys: [], runs: [], sales: [], activity: [] };

test('one mill out of a company: only its own records, and what belongs to the whole company', () => {
  const both = (extra = {}) => [{ id: 'a', mill_id: 'm1', ...extra }, { id: 'b', mill_id: 'm2', ...extra }];
  const data = {
    ...empty, mills: [{ id: 'm1' }, { id: 'm2' }], tax: { regime: 'normal' }, permits: [...both(), { id: 'c', mill_id: null }],
    ...Object.fromEntries(['farmers', 'buyers', 'buys', 'sales', 'runs', 'gate', 'stock', 'expenses', 'advances', 'advBal', 'orders', 'orderStatus', 'cash', 'adj', 'notices', 'machines', 'owedBuys', 'owedSales'].map((key) => [key, both()])),
    activity: [{ id: 1, table_name: 'sales', fields: { mill_id: 'm2' } }, { id: 2, table_name: 'mills', row_id: 'm1', fields: {} }, { id: 3, table_name: 'tax_settings', fields: {} }],
  };
  const one = M.ofMill(data, 'm1');
  for (const [key, list] of Object.entries(one)) if (Array.isArray(list)) assert.ok(!list.some((r) => r.mill_id === 'm2' || r.id === 'm2'), key);
  assert.deepEqual([one.farmers.length, one.sales.length, one.permits.map((p) => p.id), one.activity.map((a) => a.id), one.tax], [1, 1, ['a', 'c'], [2, 3], data.tax]);
});

test('a week, a month, three or six months, a year: now and before', () => {
  const of = (span, back) => Object.values(M.spanDays(span, '2026-12-23', back));
  assert.deepEqual(M.SPANS.map((s) => of(s)), [['2026-12-21', '2026-12-27'], ['2026-12-01', '2026-12-31'], ['2026-10-01', '2026-12-31'], ['2026-07-01', '2026-12-31'], ['2026-01-01', '2026-12-31']]);
  assert.deepEqual(M.SPANS.map((s) => of(s, 1)), [['2026-12-14', '2026-12-20'], ['2026-11-01', '2026-11-30'], ['2026-07-01', '2026-09-30'], ['2026-01-01', '2026-06-30'], ['2025-01-01', '2025-12-31']]);
  assert.deepEqual(of('month', 10), ['2026-02-01', '2026-02-28']);
  assert.deepEqual(Object.values(M.spanDays('week', '2027-01-01')), ['2026-12-28', '2027-01-03'], 'a week over New Year');
  assert.equal(M.spansBack('month', '2026-12-23', '2025-11-04'), 13);
  assert.deepEqual(M.monthsBetween('2026-11-01', '2027-01-31'), ['2026-11-01', '2026-12-01', '2027-01-01']);
  assert.deepEqual([M.yearsFor('2026-01-10', '2026-02-01'), M.yearsFor('2026-07-01', '2026-12-31')], [[2025, 2026], [2026]], 'January looks back on December');
});

test('an alert that was marked as done comes back when it gets worse, or after a week', () => {
  const marks = { 'permit:1': [0, NOW + M.REST], 'sig:1': [0, 0] };
  assert.equal(M.isMarked(marks, { id: 'permit:1', weight: 0 }, NOW), true);
  assert.equal(M.isMarked(marks, { id: 'permit:1', weight: 1 }, NOW), false, 'it got worse');
  assert.equal(M.isMarked(marks, { id: 'permit:1', weight: 0 }, NOW + M.REST + 1), false, 'a week later');
  assert.equal(M.isMarked(marks, { id: 'sig:1' }, NOW + 400 * DAY), true, 'a warning sign was looked at for good');
  assert.equal(M.isMarked(marks, { id: 'permit:2' }, NOW), false);
  // A permit gets heavier as its last day comes and goes.
  const permit = (days) => ({ ...empty, permits: [{ id: 'p', org_id: 'o', mill_id: null, kind: 'nib', name: 'NIB', expires_on: M.addDays('2026-12-23', days) }] });
  const weights = [25, 5, -1, -40].map((days) => M.alerts(permit(days), [], null, NOW)[0].weight);
  assert.deepEqual(weights, [...weights].sort((a, b) => a - b));
  assert.equal(new Set(weights).size, 4);
});

test('warnings and reports: urgent and late first, and each to the right people', () => {
  const notice = (id, extra) => ({ id, mill_id: 'm1', kind: 'alert', topic: 'other', body: id, urgent: false, due_on: null, author: 'rina', created_by: 'clerk', created_at: ago(2), done_at: null, ...extra });
  const data = {
    ...empty, files: [{ id: 'f', notice_id: 'report', permit_id: null, created_at: ago(1) }],
    notices: [notice('plain'), notice('soon', { due_on: '2026-12-25' }), notice('late', { due_on: '2026-12-20' }), notice('done', { done_at: ago(1) }), notice('gone', { deleted_at: ago(1) }), notice('report', { kind: 'report', urgent: true }), notice('answered', { kind: 'report', reply: 'ya', replied_at: ago(0) })],
  };
  const rows = M.noticeRows(data, 'alert', NOW);
  assert.deepEqual(rows.map((r) => r.id), ['late', 'soon', 'plain', 'done']);
  assert.deepEqual([rows[0].late, rows[0].daysLeft, rows[1].late, rows[1].daysLeft], [true, -3, false, 2]);
  assert.equal(M.noticeRows(data, 'report', NOW)[0].photo.id, 'f');
  const kinds = (me, owner) => M.writtenAlerts(data, me, owner, NOW).map((a) => `${a.id}:${a.level}`);
  assert.deepEqual(kinds('boss', true), ['own:late:bad', 'own:soon:warn', 'own:plain:warn', 'report:report:bad', 'report:answered:warn']);
  assert.deepEqual(kinds('clerk', false), ['own:late:bad', 'own:soon:warn', 'own:plain:warn', 'reply:answered:warn'], 'the writer hears of the answer');
});

test('farmers: what they sold ever, what is still to pay, what they owe, and what waits on this phone', () => {
  const buy = { id: 'b1', mill_id: 'm1', farmer_id: 'f1', gross_kg: 1000, net_kg: 1000, price_per_kg: 7000, total_rp: 7000000, advance_rp: 500000, paid: false, created_at: ago(1), moisture_pct: 20 };
  const data = {
    ...empty, mills: [{ id: 'm1' }], farmers: [{ id: 'f2', name: 'Bu Ani', mill_id: 'm1' }, { id: 'f1', name: 'Pak Budi', mill_id: 'm1' }, { id: 'f3', name: 'X', mill_id: 'm1', deleted_at: ago(1) }],
    buys: [buy, { ...buy, id: 'b2', net_kg: 200, total_rp: 1400000, advance_rp: 0, _pending: true }], owedBuys: [buy], sold: [{ farmer_id: 'f1', loads: 40, kg: 90000, rp: 630000000, last_at: ago(1) }], advBal: [{ farmer_id: 'f1', mill_id: 'm1', left_rp: 250000 }],
  };
  const [first, second, ...more] = M.farmerRows(data);
  assert.deepEqual([first.name, first.loads, first.soldKg, first.toPay, first.owes], ['Pak Budi', 41, 90200, 7900000, 250000]);
  assert.deepEqual([second.name, second.loads, second.toPay, more.length], ['Bu Ani', 0, 0, 0]);
});

test('the books: profit on the rice that was sold, money when it was really paid, two mills added up', () => {
  const day = (mill_id, d, sums) => ({ mill_id, day: d, ...sums });
  const books = {
    year: 2026,
    days: [
      day('m1', '2026-01-05', { buyKg: 1000, buyRp: 7000000, paddyKg: 1000, riceKg: 500, saleKg: 200, saleRp: 3000000, otherRp: 100000 }),
      day('m1', '2026-02-03', { saleKg: 100, saleRp: 1500000 }), // nothing bought or milled in February: January's price and yield count
      day('m2', '2026-01-09', { buyKg: 100, buyRp: 800000, paddyKg: 100, riceKg: 50 }),
    ],
    costs: [{ mill_id: 'm1', month: 1, kind: 'diesel', rp: 50000 }, { mill_id: 'm2', month: 1, kind: 'diesel', rp: 20000 }, { mill_id: 'm2', month: 1, kind: 'wages', rp: 30000 }],
    money: [{ mill_id: 'm1', month: 1, sales: 2000000, paddy: 5000000, expenses: 50000 }, { mill_id: 'm1', month: 2, sales: 1000000, repaid: 100000, advances: 300000 }],
  };
  const { months, year } = M.bookYear(books, ['m1']);
  assert.deepEqual([months[0].income, months[0].paddy, months[0].spent, months[0].profit], [3100000, 2800000, 50000, 250000]); // Rp14.000 of paddy in a kilo of rice
  assert.deepEqual([months[1].paddy, months[1].profit], [1400000, 100000]);
  assert.deepEqual([months[1].moneyIn, months[1].moneyOut, year.moneyIn, year.moneyOut], [1100000, 300000, 3100000, 5350000]);
  assert.equal(year.profit, 350000);
  const all = M.bookYear(books, ['m1', 'm2']).year;
  assert.deepEqual([all.costs, all.profit], [{ diesel: 70000, wages: 30000 }, 300000]);
  // Rice was sold, but there never was a price or a yield: no profit is made up.
  assert.equal(M.bookYear({ year: 2026, costs: [], money: [], days: [day('m1', '2026-01-05', { saleKg: 1, saleRp: 1 })] }, ['m1']).year.profit, null);
  assert.equal(M.bookYear(books, []).year.income, 0);
});

test('any period added up at once is the same as adding its days one by one', () => {
  const buys = Array.from({ length: 60 }, (_, k) => ({ id: `b${k}`, mill_id: k % 3 ? 'a' : 'b', net_kg: 100.1 + k, price_per_kg: 6500, created_at: ago(k * 1.4) }));
  const data = { ...empty, at: NOW, buys, runs: [], sales: [], adj: [], older: [{ mill_id: 'a', day: '2025-12-24', buyKg: 500.5, buyRp: 3250000 }] };
  for (const [until, days] of [['2026-12-23', 1], ['2026-12-23', 30], ['2026-11-02', 7], ['2026-12-20', 400], ['2025-12-23', 5]]) {
    const each = Array.from({ length: days }, (_, k) => M.windowSum(data, ['a', 'b', 'gone'], new Date(Date.parse(until) - k * DAY).toISOString().slice(0, 10), 1));
    assert.ok(Math.abs(M.windowSum(data, ['a', 'b', 'gone'], until, days).buyKg - each.reduce((sum, x) => sum + x.buyKg, 0)) < 0.01, `${days} days until ${until}`);
  }
  assert.equal(M.windowSum(data, ['a'], '2025-12-23', 400).buyKg, 0); // nothing before the first record, also not a crumb
});

test('the weather: the lists of the service become hours and days, and the next dry hours are found', () => {
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-${23 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  const answer = (rain) => ({
    current: { temperature_2m: 31, apparent_temperature: 36, relative_humidity_2m: 70, wind_speed_10m: 9, weather_code: 95, is_day: 0 },
    hourly: { time, temperature_2m: time.map((_, i) => 24 + (i % 24) / 4), precipitation_probability: time.map((_, i) => rain(i % 24)), weather_code: time.map(() => 61) },
    daily: { time: ['2026-12-23'], temperature_2m_min: [23], temperature_2m_max: [33], precipitation_probability_max: [null], weather_code: [2] },
  });
  const w = readWeather(answer((h) => (h >= 15 ? 80 : 10)));
  assert.deepEqual([w.now, w.hours[1], w.days[0]], [{ temp: 31, feels: 36, humidity: 70, wind: 9, sky: 'storm', night: true }, { at: '2026-12-23T01', temp: 24.25, rain: 10, sky: 'rain' }, { day: '2026-12-23', low: 23, high: 33, rain: 0, sky: 'cloudy' }]);
  const at = (hour) => nextHours(w.hours, Date.parse(`2026-12-23T${hour}:20:00+07:00`));
  assert.deepEqual([at('10').hours[0].at, at('10').hours.length, at('10').dry], ['2026-12-23T10', 12, { from: 0, to: 5 }], 'dry until three');
  assert.deepEqual(at('04').dry, { from: 3, to: 11 }, 'from seven, when the sun is up');
  assert.equal(at('16').dry, null, 'rain, then night');
  assert.equal(nextHours(readWeather(answer(() => 90)).hours, NOW).dry, null);
});
