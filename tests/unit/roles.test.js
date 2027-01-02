// What the screen lets a role do is never more than what the database lets it do (tests/db tries the database itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAN } from '../../src/lib/model/people.ts';
import { MAY } from '../db/helpers/may.js';

const LETTER = { owner: 'o', manager: 'm', clerk: 'c', operator: 'p', accountant: 'a', viewer: 'v' }, [read, add, change] = [0, 1, 2];
/** Each button or page, and what the database has to allow for it. */
const NEEDS = {
  money: [['mills', read], ['sales', read]], buy: [['paddy_purchases', add]], buysSee: [['paddy_purchases', read]], mill: [['milling_runs', add]], sell: [['sales', add], ['buyers', add]], service: [['machines', change]],
  hide: [['paddy_purchases', change], ['milling_runs', change], ['sales', change], ['expenses', change], ['advances', change]], settings: [['mills', change]], permitsSee: [['permits', read]], permitsAdd: [['permits', add], ['permits', change]],
  stock: [['stock_adjustments', read]], adjust: [['stock_adjustments', add]], payFarmer: [['paddy_purchases', change]], payBuyer: [['sales', change]], history: [['notices', read]],
  expensesSee: [['expenses', read]], expensesAdd: [['expenses', add]], advancesSee: [['advances', read]], advancesAdd: [['advances', add]], ordersAdd: [['orders', add], ['orders', change]], approve: [['expenses', change]], cashCount: [['cash_counts', add]],
  farmersAdd: [['farmers', add]], farmersEdit: [['farmers', change]], tollIn: [['toll_lots', add], ['toll_owners', add]], tollMill: [['toll_runs', add]], tollRunsSee: [['toll_runs', read]], tollDeal: [['toll_terms', add], ['toll_lots', change]],
  tollOut: [['toll_outs', add]], tollFee: [['toll_fees', add]], qualitySee: [['quality_sheets', read]], qualityAdd: [['quality_sheets', add]], dryingSee: [['drying_loads', read]], dryingAdd: [['drying_loads', add], ['drying_loads', change]],
  harvest: [['plantings', read], ['plantings', add], ['plantings', change]], remind: [['buyers', change]], credit: [['debts', add]], bank: [['mills', read], ['debts', read]], devices: [['devices', add], ['devices', change]], import: [['imports', add]],
};
/** Not a table of its own: made from other tables or views, with a test of its own in tests/db. */
const ELSEWHERE = ['tax', 'report', 'signals', 'activity', 'write', 'answer', 'photoSee', 'ordersSee'];

test('no button promises what the database refuses', () => {
  for (const [what, roles] of Object.entries(CAN)) {
    if (ELSEWHERE.includes(what)) continue;
    assert.ok(NEEDS[what], `${what} is new: say here which table it needs`);
    for (const [table, verb] of NEEDS[what]) for (const role of roles) assert.ok(MAY[table][verb].includes(LETTER[role]), `${role} has ${what} on screen, but the database refuses ${['reading', 'adding to', 'changing'][verb]} ${table}`);
  }
});

test('only the owner has what is about the whole business or about who may do what', () => {
  for (const what of ['settings', 'approve', 'activity', 'credit', 'bank', 'devices', 'import', 'answer']) assert.deepEqual(CAN[what], ['owner'], what);
  for (const [what, roles] of Object.entries(CAN)) assert.ok(roles.includes('owner'), `the owner may ${what}`);
  // A viewer only looks, and the clerk and the operator never see what the mill earns.
  const may = (role) => Object.keys(CAN).filter((what) => CAN[what].includes(role));
  assert.ok(may('viewer').every((what) => /See$|^(money|stock|history|report)$/.test(what)), may('viewer').join());
  for (const role of ['clerk', 'operator']) assert.ok(!may(role).some((what) => ['money', 'report', 'expensesSee', 'signals', 'harvest', 'tollDeal'].includes(what)), role);
});
