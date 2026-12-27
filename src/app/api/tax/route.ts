// Tax details of the company (one set, made together with the company): change them.
import { records } from '@/server/records';
export const { PATCH } = records('tax_settings', {
  change: ['entity', 'regime', 'registered_on', 'prior_year', 'prior_turnover_rp', 'pph25_monthly', 'pph21_monthly', 'pph23_monthly'],
  key: { column: 'org_id', query: 'org' },
  stamp: 'updated_at',
});
