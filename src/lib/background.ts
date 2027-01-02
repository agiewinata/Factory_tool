// What the app listens to while it is open: signal coming and going, a check for news every minute,
// the window changing size, and the keyboard.
import { useEffect } from 'react';
import { closeSheet, openMill, setMode } from './actions';
import { goTo } from './nav';
import { mayOpen, pageForLetter } from './pages';
import { sendOutbox } from './refresh';
import { saved } from './storage';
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
    addEventListener('keydown', shortcut, { signal });
    document.addEventListener('visibilitychange', checkForNews, { signal });
    const every = setInterval(checkForNews, 60000);
    if (saved.get('giling:scale', null)) import('./scale').then((x) => x.resumeScale());
    return () => { stop.abort(); clearInterval(every); clearTimeout(timer); };
  }, []);
}

/** On a computer: 1 to 9 open a mill, a letter opens its page (lib/pages.ts), Escape closes what is on top. */
function shortcut(e: KeyboardEvent) {
  const { S, V } = getBase();
  if (e.key === 'Escape' && !S.photo) closeSheet(); // the photo viewer closes itself
  const typing = (e.target as HTMLElement).matches?.('input,select,textarea');
  if (S.mode !== 'web' || !V || S.sheet.on || S.setup || typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const mill = S.data?.mills[Number(e.key) - 1], page = pageForLetter(e.key);
  if (mill) openMill(mill.id);
  else if (page && mayOpen(V, page)) goTo(page);
}
