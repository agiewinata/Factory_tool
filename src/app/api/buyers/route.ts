// Buyers: add one, or change or erase their phone number.
import { records } from '@/server/records';
export const { POST, PATCH } = records('buyers', {
  add: ['org_id', 'name', 'kind', 'phone'],
  change: ['phone'],
});
