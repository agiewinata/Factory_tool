// Orders from buyers: add one, close it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('orders', {
  add: ['mill_id', 'buyer_id', 'item', 'kg', 'price_per_kg', 'due_on', 'note', 'created_at'],
  change: ['closed_at', 'deleted_at'],
});
