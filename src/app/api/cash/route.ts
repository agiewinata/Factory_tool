// Counting the cash box: add a count, or delete (hide) one. What should be in the box is worked out by the database.
import { records } from '@/server/records';
export const { POST, PATCH } = records('cash_counts', { add: ['mill_id', 'counted_rp', 'note'], change: ['deleted_at'] });
