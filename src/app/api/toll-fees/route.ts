// The fee for milling somebody else's paddy that was paid: record it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('toll_fees', {
  add: ['mill_id', 'lot_id', 'amount_rp', 'how', 'created_at'],
  change: ['deleted_at'],
});
