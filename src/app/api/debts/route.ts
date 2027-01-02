// Old bills from before the app: add one, mark it paid, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('debts', {
  add: ['mill_id', 'buyer_id', 'farmer_id', 'amount_rp', 'since_on', 'note'],
  change: ['paid', 'paid_how', 'deleted_at'],
});
