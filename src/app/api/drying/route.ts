// Loads in the dryer or the sun: start one, finish it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('drying_loads', {
  add: ['mill_id', 'lot_id', 'how', 'device_id', 'wet_kg', 'wet_pct', 'note', 'created_at'],
  change: ['dry_kg', 'dry_pct', 'fuel', 'fuel_amount', 'done_at', 'deleted_at'],
});
