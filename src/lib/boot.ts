// What has to happen in the browser before the first screen, in this order.
import { setMode } from './actions';
import { PREVIEW, answerWith } from './api';
import { wake } from './store';
import { saved } from './storage';

async function open() {
  if (PREVIEW) {
    // The demo: the sample mill answers in place of a server, and its owner is signed in.
    const demo = await import('./preview');
    saved.set('giling:me', await demo.seed());
    answerWith(demo.answer);
  }
  wake();
  setMode(); // before the first draw, so a computer never flashes the phone design
}

let opening: Promise<void> | undefined;
/** Once per visit: while you work on the app React runs every effect twice, and the second time a link from an email would be gone. */
export const boot = () => (opening ??= open());
