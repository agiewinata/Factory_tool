// Permits and licences: add one, or delete (hide) one. A renewal is a new one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('permits', {
  add: ['org_id', 'mill_id', 'kind', 'name', 'number', 'issued_on', 'expires_on', 'note'],
  change: ['deleted_at'],
});
