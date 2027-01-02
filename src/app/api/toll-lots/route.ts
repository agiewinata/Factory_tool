// Somebody else's paddy that came in: write it down, give it other terms, close it, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('toll_lots', {
  add: ['mill_id', 'owner_id', 'paddy_kg', 'moisture_pct', 'sacks', 'doc_no', 'note', 'reading_id', 'tare_id', 'created_at'],
  change: ['terms_id', 'closed_at', 'deleted_at'],
});
