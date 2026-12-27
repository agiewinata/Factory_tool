// Expenses (diesel, wages, electricity ...): add one, approve one, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('expenses', {
  add: ['mill_id', 'kind', 'amount_rp', 'spent_on', 'how', 'note', 'replaces'],
  change: ['approved_at', 'deleted_at'],
});
