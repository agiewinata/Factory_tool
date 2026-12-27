// The windows the tests work in, opened when first needed: the owner's phone, the gate clerk's phone, and a computer with the sample company.
import { open } from './helpers.mjs';

const windows = {};
const once = (name, ...size) => async () => (windows[name] ??= await open(...size));
export const ownersPhone = once('owner', 390, 844);
export const clerksPhone = once('clerk', 360, 780);
export const computer = once('computer', 1440, 900);
