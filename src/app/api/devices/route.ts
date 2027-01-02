// Scales and dryer sensors: connect one, or take it off. Its key comes from /api/devices/<id>/key.
import { records } from '@/server/records';
export const { POST, PATCH } = records('devices', {
  add: ['mill_id', 'kind', 'name'],
  change: ['deleted_at'],
});
