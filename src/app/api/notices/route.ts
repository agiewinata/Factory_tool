// What people write themselves: warnings for everyone at the mill, and reports to the owner. Add one, answer it, mark it done, or delete (hide) it.
import { records } from '@/server/records';
export const { POST, PATCH } = records('notices', {
  add: ['mill_id', 'kind', 'topic', 'body', 'urgent', 'due_on', 'created_at'],
  change: ['reply', 'done_at', 'deleted_at'],
});
