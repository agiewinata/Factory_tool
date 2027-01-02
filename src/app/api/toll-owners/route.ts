// Whose paddy is milled here for a fee: add someone, put their name or kind right, change or erase their phone number, or hide them.
import { records } from '@/server/records';
export const { POST, PATCH } = records('toll_owners', {
  add: ['mill_id', 'name', 'kind', 'phone'],
  change: ['name', 'kind', 'phone', 'deleted_at'],
});
