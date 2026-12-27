// Opening stock and recounts: add one, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('stock_adjustments', { add: ['mill_id', 'item', 'kg', 'note', 'created_at'], change: ['deleted_at'] });
