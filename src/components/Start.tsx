'use client';

// The very first thing that runs in the browser, before the app itself is loaded.
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { registerOffline } from '@/lib/offline';

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === '1';
// Only in the browser: the app reads what is saved on the phone as soon as it loads.
const Giling = dynamic(() => import('./Giling'), { ssr: false });

/** Never run inside another site's frame, where a hidden page could trick a tap. */
function framed() {
  try { return window.top !== window.self; } catch { return true; }
}

export default function Start() {
  const [go, setGo] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (PREVIEW) {
      // The stand-alone preview: the sample mill is put in this browser before the app (and its login) starts.
      // It is shown inside a viewer's frame, so the frame rule and the offline copy are left out here.
      import('@/lib/preview-start').then((m) => m.prepare()).then(() => setGo(true)).catch((e) => setFailed('Preview could not start: ' + e.message));
      return;
    }
    if (framed()) return;
    registerOffline();
    setGo(true);
  }, []);
  if (failed) return <p>{failed}</p>;
  return go ? <Giling /> : null;
}
