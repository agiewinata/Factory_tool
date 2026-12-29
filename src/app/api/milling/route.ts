// Milling results: record one, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('milling_runs', {
  add: ['mill_id', 'farmer_id', 'paddy_kg', 'rice_kg', 'broken_kg', 'bran_kg', 'husk_kg', 'head_rice_pct', 'broken_pct', 'created_at', 'replaces'],
  change: ['deleted_at'],
});
