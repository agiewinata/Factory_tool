// Quality sheets, one for a batch: add one, or delete (hide) one. Its photo goes to /api/files.
import { records } from '@/server/records';
export const { POST, PATCH } = records('quality_sheets', {
  add: ['mill_id', 'run_id', 'toll_run_id', 'water_pct', 'broken_pct', 'menir_pct', 'polish_pct', 'other_pct', 'paddy_grains', 'dirt_pct', 'note', 'created_at'],
  change: ['deleted_at'],
});
