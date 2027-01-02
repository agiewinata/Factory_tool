// What a scale or dryer sends by itself (POST, with its key and no login), and its newest numbers for the screen (GET).
import { addReading, readings } from '@/server/devices';
import { route } from '@/server/http';
export const GET = route(readings);
export const POST = addReading;
