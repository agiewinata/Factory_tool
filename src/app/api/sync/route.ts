// Everything one company needs on screen: all of it the first time, after that only what changed.
import { idFrom, route } from '@/server/http';
import { sync } from '@/server/sync';
export const GET = route(({ query, person }) => sync(person.id, idFrom(query, 'org'), query));
