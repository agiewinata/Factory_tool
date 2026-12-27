// What the app listens to while it is open: signal coming and going, a check for news every minute,
// the window changing size, the Escape key, and the back button while something is open on top of the page.
import { useEffect } from 'react';
import { answer, backOnTop, leaveSheet, setMode } from './actions';
import { listenForBack } from './back';
import { sendOutbox } from './refresh';
import { wakeUp } from './session';
import { getBase, set } from './store';

const checkForNews = () => {
  const { S } = getBase();
  if (!document.hidden && S.user && S.orgId && !S.sheet.on) sendOutbox({ andRefresh: true });
};

export function useBackground() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const stop = new AbortController(), { signal } = stop;
    addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(setMode, 200); }, { signal });
    addEventListener('hashchange', setMode, { signal });
    addEventListener('online', () => { set({ online: true }); wakeUp(); }, { signal });
    addEventListener('offline', () => set({ online: false }), { signal });
    addEventListener('keydown', escape, { signal });
    listenForBack(backOnTop, signal);
    document.addEventListener('visibilitychange', checkForNews, { signal });
    const every = setInterval(checkForNews, 60000);
    return () => { stop.abort(); clearInterval(every); clearTimeout(timer); };
  }, []);
}

/** Escape closes what is on top. */
function escape(e: KeyboardEvent) {
  const { S } = getBase();
  if (e.key !== 'Escape' || S.photo) return; // the photo viewer closes itself
  if (S.ask) answer(false); else if (S.sheet.on) leaveSheet();
}
