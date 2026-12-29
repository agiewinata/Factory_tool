// Starting a company with its first mill.
import { startCompany } from '@/server/company';
import { route } from '@/server/http';
export const POST = route(startCompany);
