// Old records from an Excel file: the app reads the file and sends the rows, all of them are saved or none. PATCH takes the whole import back.
import { route } from '@/server/http';
import { importRows } from '@/server/import';
import { records } from '@/server/records';
export const POST = route(importRows);
export const { PATCH } = records('imports', { change: ['deleted_at'] });
