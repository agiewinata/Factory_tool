// What was handed back to the owner of the paddy: record it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('toll_outs', {
  add: ['mill_id', 'lot_id', 'item', 'kg', 'taken_by', 'created_at'],
  change: ['deleted_at'],
});
