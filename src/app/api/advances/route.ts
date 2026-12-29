// Advances to farmers (kasbon): lend or pay back, approve one, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('advances', {
  add: ['org_id', 'farmer_id', 'mill_id', 'kind', 'amount_rp', 'given_on', 'how', 'note'],
  change: ['approved_at', 'deleted_at'],
});
