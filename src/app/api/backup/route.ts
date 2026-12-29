// Every record of a company, for the owner's backup file.
import { backup } from '@/server/backup';
import { idFrom, route } from '@/server/http';
export const GET = route(({ query, person }) => backup(person.id, idFrom(query, 'org')));
