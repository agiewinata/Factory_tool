// A year of totals per mill: every day for the profit calendar, every month for the accounting page.
import { books } from '@/server/books';
import { idFrom, route } from '@/server/http';
export const GET = route(({ query, person }) => books(person.id, idFrom(query, 'org'), query));
