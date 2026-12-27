// The back button of the phone while something is open on top of the page: it goes one step back there, instead of leaving the page.
// For that, opening something adds one extra entry for the same page to the browser's history.
let extra = false; // is our extra entry there now?
let ownBack = false; // we took it away ourselves, so that press of "back" means nothing
let onBack: () => boolean = () => false;

/** `run` does what "back" means for what is open now, and says whether something is still open after it. */
export function listenForBack(run: () => boolean, signal: AbortSignal) {
  onBack = run;
  addEventListener('popstate', () => {
    if (ownBack) { ownBack = false; return; }
    if (!extra) return;
    extra = false;
    if (onBack()) opened();
  }, { signal });
}
/** Something opened on top of the page. */
export function opened() {
  if (extra) return;
  extra = true;
  history.pushState({ onTop: true }, '');
}
/** It closed again, without the back button. */
export function closed() {
  if (!extra) return;
  extra = false;
  ownBack = true;
  history.back();
}
/** Another page opened from there: the extra entry is used up by it. */
export const leftBehind = () => { extra = false; };
export const isExtra = () => extra;
/** Resolves once our own press of "back" is done, so that moving to another page does not get in its way. */
export const settled = () => (ownBack ? new Promise<void>((done) => { addEventListener('popstate', () => done(), { once: true }); }) : Promise.resolve());
