// What was agreed with somebody whose paddy is milled here. Only added: other terms are a new record.
import { records } from '@/server/records';
export const { POST } = records('toll_terms', {
  add: ['mill_id', 'owner_id', 'fee_how', 'fee_rp', 'fee_pct', 'rice_pct', 'extras'],
});
