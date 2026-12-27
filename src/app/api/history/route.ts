// Records of one month, for looking back further than the 90 days that every browser keeps.
import { history } from '@/server/history';
import { idFrom, route } from '@/server/http';
export const GET = route(({ query, person }) => history(person.id, idFrom(query, 'org'), query));
