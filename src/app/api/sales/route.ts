// Sales of rice, broken rice, bran and husk: record one, mark it paid, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('sales', {
  add: ['mill_id', 'buyer_id', 'item', 'kg', 'price_per_kg', 'order_id', 'sheet_id', 'paid', 'paid_how', 'created_at', 'replaces'],
  change: ['paid', 'paid_how', 'deleted_at'],
});
