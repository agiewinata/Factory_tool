'use client';

// The app: which screen shows, and the things that listen in the background.
import { useEffect } from 'react';
import { closeSheet, goWeb, openMill, sendOutbox, setMode, start } from '@/lib/actions';
import { getBase, mayOpen, set, useBase, type WebView } from '@/lib/store';
import * as db from '@/lib/db';
import SignIn from './auth/SignIn';
import CodeScreen from './auth/CodeScreen';
import Setup from './auth/Setup';
import PhoneApp from './phone/PhoneApp';
import WebApp from './web/WebApp';
import PhotoViewer from './shared/PhotoViewer';

// Set before the first draw, so a computer never flashes the phone design.
setMode();
// The browser tests look at the records through this while you run `npm run dev`; it is not in the built app.
if (process.env.NODE_ENV === 'development') Object.assign(window, { gilingDb: db });

export default function Giling() {
  const { S, V } = useBase();
  useEffect(start, []);
  useBackground();
  useEffect(() => { document.documentElement.lang = S.lang; }, [S.lang]);

  const signedIn = !!S.session;
  const open = signedIn && !S.needCode && !S.recover && !S.setup && !!V;
  return (
    <>
      <div id="A" hidden={open}>
        {signedIn && S.needCode ? <CodeScreen />
          : !signedIn || S.recover ? <SignIn />
            : !S.orgId || S.setup ? <Setup />
              : !open && <div className="auth"><p className="lab">…</p></div>}
      </div>
      <div id="P" hidden={!open || S.mode !== 'phone'}>{open && S.mode === 'phone' && <PhoneApp />}</div>
      <div id="W" hidden={!open || S.mode !== 'web'}>{open && S.mode === 'web' && <WebApp />}</div>
      {open && S.photo && <PhotoViewer key={S.photo.id} {...S.photo} />}
      <div className={`toast${S.toast.on ? ' on' : ''}`} id="toast" role="status">{S.toast.text}</div>
    </>
  );
}

/** Signal coming and going, a check for news every minute, the window changing size, and keyboard shortcuts. */
function useBackground() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = {
      resize: () => { clearTimeout(timer); timer = setTimeout(setMode, 200); },
      hashchange: setMode,
      online: () => { set({ online: true }); sendOutbox(); },
      offline: () => set({ online: false }),
      keydown: shortcut,
    };
    const seen = () => { if (!document.hidden && getBase().S.session) sendOutbox({ andRefresh: true }); };
    const every = setInterval(() => {
      const { S } = getBase();
      if (!document.hidden && S.session && S.orgId && !S.sheet.on) sendOutbox({ andRefresh: true });
    }, 60000);
    for (const [name, fn] of Object.entries(on)) addEventListener(name, fn as EventListener);
    document.addEventListener('visibilitychange', seen);
    return () => {
      for (const [name, fn] of Object.entries(on)) removeEventListener(name, fn as EventListener);
      document.removeEventListener('visibilitychange', seen);
      clearInterval(every); clearTimeout(timer);
    };
  }, []);
}

const KEYS: Record<string, WebView> = { o: 'overview', u: 'margin', b: 'money', r: 'history', k: 'books', p: 'watch', l: 'legal' };
/** On a computer: 1 to 9 open a mill, letters open a screen, Escape closes what is on top. */
function shortcut(e: KeyboardEvent) {
  const { S, V } = getBase();
  // The photo viewer closes itself on Escape.
  if (e.key === 'Escape') { if (!S.photo) closeSheet(); return; }
  const el = e.target as HTMLElement;
  if (S.mode !== 'web' || !V || S.sheet.on || S.setup || el.matches?.('input,select,textarea')) return;
  if (e.key === 'Enter' && el.dataset?.wmill) { openMill(el.dataset.wmill); return; }
  const k = e.key.toLowerCase();
  if (/^[1-9]$/.test(k)) { const mill = V.snaps[+k - 1]; if (mill) openMill(mill.id); return; }
  if (KEYS[k] && mayOpen(V, KEYS[k])) goWeb(KEYS[k]);
}
