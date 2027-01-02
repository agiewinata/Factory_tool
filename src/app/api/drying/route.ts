// Loads in the dryer or the sun: start one (or write down one that is done), finish it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('drying_loads', {
  add: ['mill_id', 'lot_id', 'how', 'device_id', 'wet_kg', 'wet_pct', 'dry_kg', 'dry_pct', 'fuel', 'fuel_amount', 'done_at', 'note', 'created_at'],
  change: ['dry_kg', 'dry_pct', 'fuel', 'fuel_amount', 'done_at', 'deleted_at'],
});
