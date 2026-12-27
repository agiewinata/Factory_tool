// Companies: start one with its first mill, or change its name or the amount above which the owner must say yes.
import { startCompany } from '@/server/company';
import { route } from '@/server/http';
import { records } from '@/server/records';
export const POST = route(startCompany);
export const { PATCH } = records('organizations', { change: ['name', 'approve_over_rp'] });
