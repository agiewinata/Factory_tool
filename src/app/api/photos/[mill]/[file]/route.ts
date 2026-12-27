// Photos of the scale, one per purchase: send one, or look at one.
import { route } from '@/server/http';
import { getPhoto, putPhoto } from '@/server/photos';
export const PUT = route(putPhoto);
export const GET = route(getPhoto);
