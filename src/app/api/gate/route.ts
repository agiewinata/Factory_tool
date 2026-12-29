// Trucks at the gate: write one down, mark it weighed, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('gate_visits', {
  add: ['mill_id', 'plate', 'farmer_id', 'arrived_at'],
  change: ['done_at', 'deleted_at'],
});
