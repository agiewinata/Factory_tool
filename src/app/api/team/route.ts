// Staff: give someone a job in the company by their email, or take it away.
import { records } from '@/server/records';
export const { POST, DELETE } = records('memberships', { add: ['org_id', 'email', 'role', 'mill_id'] });
