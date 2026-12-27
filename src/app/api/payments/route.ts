// Part of a purchase or sale that was paid: write it down, or delete (hide) it. The last part marks the record itself as paid.
import { records } from '@/server/records';
export const { POST, PATCH } = records('payments', {
  add: ['mill_id', 'purchase_id', 'sale_id', 'amount_rp', 'how'],
  change: ['deleted_at'],
});
