// The windows the tests work in, opened when first needed: the owner's phone, the gate clerk's phone, a computer with the sample company, and its operator's phone.
import { open } from './helpers.mjs';

const windows = {};
const once = (name, ...size) => async () => (windows[name] ??= await open(...size));
export const ownersPhone = once('owner', 390, 844);
export const clerksPhone = once('clerk', 360, 780);
export const computer = once('computer', 1440, 900);
export const operatorsPhone = once('operator', 390, 844);
