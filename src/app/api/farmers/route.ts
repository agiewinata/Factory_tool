// Farmers: add one, or change or erase their village and phone number.
import { records } from '@/server/records';
export const { POST, PATCH } = records('farmers', {
  add: ['org_id', 'name', 'village', 'phone'],
  change: ['village', 'phone'],
});
