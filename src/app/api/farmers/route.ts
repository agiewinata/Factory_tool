// Farmers of a mill: add one, put their name right, or change or erase their village and phone number.
import { records } from '@/server/records';
export const { POST, PATCH } = records('farmers', {
  add: ['mill_id', 'name', 'village', 'phone'],
  change: ['name', 'village', 'phone'],
});
