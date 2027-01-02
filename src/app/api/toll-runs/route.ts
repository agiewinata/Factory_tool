// What came out when somebody else's paddy was milled: record one, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('toll_runs', {
  add: ['mill_id', 'lot_id', 'paddy_kg', 'rice_kg', 'broken_kg', 'bran_kg', 'husk_kg', 'created_at'],
  change: ['deleted_at'],
});
