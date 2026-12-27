'use client';

// The very first thing that runs in the browser. The pages themselves are only drawn there: they need what is saved on this phone.
import { useEffect, useState, type ReactNode } from 'react';
import { PREVIEW } from '@/lib/api';
import { boot } from '@/lib/boot';
import { registerOffline } from '@/lib/offline';
import Giling from './Giling';

/** Never run inside another site's frame, where a hidden page could trick a tap. */
function framed() {
  try { return window.top !== window.self; } catch { return true; }
}

export default function Start({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (framed()) return;
    if (!PREVIEW) registerOffline();
    boot().then(() => setReady(true), (e) => setFailed(`Giling could not start: ${e.message}`));
  }, []);
  if (failed) return <p>{failed}</p>;
  return ready ? <Giling>{children}</Giling> : <title>Giling</title>;
}
