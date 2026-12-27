// Machines: add one, or mark it serviced.
import { records } from '@/server/records';
export const { POST, PATCH } = records('machines', {
  add: ['mill_id', 'name', 'service_every_days', 'last_service_on'],
  change: ['last_service_on'],
});
