// Documents of a permit and the photo of a report: send one, or open one.
import { getFile, putFile } from '@/server/files';
import { route } from '@/server/http';
export const PUT = route(putFile);
export const GET = route(getFile);
