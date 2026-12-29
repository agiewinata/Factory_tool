// Purchases, milling results or sales of one mill in one year, for the history page. Only asked for when someone picks a year.
import { history } from '@/server/books';
import { idFrom, route } from '@/server/http';
export const GET = route(({ query, person }) => history(person.id, idFrom(query, 'mill'), query));
