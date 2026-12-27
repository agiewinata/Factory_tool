// Staff: give someone a job in the company by their email, change the name on it, or take it away.
import { records } from '@/server/records';
export const { POST, PATCH, DELETE } = records('memberships', { add: ['org_id', 'email', 'name', 'role', 'mill_id'], change: ['name'] });
