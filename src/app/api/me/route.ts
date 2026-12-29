// Who is signed in, their companies, and their jobs there.
import { route } from '@/server/http';
import { me } from '@/server/me';
export const GET = route(({ person }) => me(person));
