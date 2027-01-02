// What each role may do with each table. tests/db/attack-every-table.test.js tries all of it on the database, and
// tests/unit/roles.test.js holds the buttons on screen next to it.
// Who may read, add, and change (pay, close, hide) at a mill: o owner, m manager, c gate clerk, p operator, a accountant, v viewer.
export const MAY = {
  mills: ['omav', 'o', 'o'], // the clerk and the operator read my_mills, without the money
  farmers: ['omcav', 'omcp', 'om'], // the operator reads my_farmers, without phone numbers
  buyers: ['omav', 'om', 'om'],
  machines: ['omcpav', 'om', 'omp'],
  permits: ['omav', 'om', 'om'],
  gate_visits: ['omcav', 'omc', 'omc'],
  paddy_purchases: ['omcav', 'omc', 'om'],
  milling_runs: ['ompav', 'omp', 'om'],
  orders: ['omav', 'om', 'om'], // the operator reads my_orders, without the price
  sales: ['omav', 'om', 'oma'],
  stock_adjustments: ['ompav', 'om', 'om'],
  expenses: ['omav', 'oma', 'om'],
  advances: ['omcav', 'om', 'om'],
  cash_counts: ['oma', 'oma', 'o'],
  notices: ['omcpav', 'omcpa', 'omcpa'],
  toll_owners: ['omcav', 'omc', 'om'],
  toll_terms: ['omav', 'om', ''],
  toll_lots: ['omcpav', 'omc', 'om'],
  toll_runs: ['ompav', 'omp', 'om'],
  toll_outs: ['omav', 'om', 'om'],
  toll_fees: ['omav', 'oma', 'om'],
  quality_sheets: ['ompav', 'omp', 'om'],
  devices: ['omcp', 'o', 'o'],
  drying_loads: ['ompav', 'omp', 'omp'],
  plantings: ['om', 'om', 'om'],
  debts: ['omav', 'o', 'oma'],
  imports: ['o', 'o', 'o'],
};
