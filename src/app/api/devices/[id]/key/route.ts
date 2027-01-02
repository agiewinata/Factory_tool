// A new key for a scale or dryer sensor. It is shown once; an earlier key stops working.
import { newKey } from '@/server/devices';
import { route } from '@/server/http';
export const POST = route(newKey);
