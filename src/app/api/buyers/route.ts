// Buyers of a mill: add one, change or erase their phone number, note that they were reminded, or (the owner) how much they may owe and for how long.
import { records } from '@/server/records';
export const { POST, PATCH } = records('buyers', {
  add: ['mill_id', 'name', 'kind', 'phone', 'limit_rp', 'pay_days'],
  change: ['phone', 'limit_rp', 'pay_days', 'reminded_at'],
});
