// Taking a document off a permit (it is hidden, never removed for good).
import { records } from '@/server/records';
export const { PATCH } = records('files', { change: ['deleted_at'] });
