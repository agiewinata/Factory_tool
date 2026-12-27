'use client';

// The app around every page: signing in first, then the phone or the computer design with the open page in it.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { closeSheet } from '@/lib/actions';
import { useBackground } from '@/lib/background';
import { setRouter, swapTo } from '@/lib/nav';
import { mayOpen, pageAt, trail } from '@/lib/pages';
import { start } from '@/lib/session';
import { useApp, useBase } from '@/lib/store';
import CodeScreen from './auth/CodeScreen';
import Setup from './auth/Setup';
import SignIn from './auth/SignIn';
import PhoneApp from './phone/PhoneApp';
import PhotoViewer from './shared/PhotoViewer';
import WebApp from './web/WebApp';

export default function Giling({ children }: { children: ReactNode }) {
  const { S } = useBase();
  const router = useRouter();
  useEffect(() => setRouter(router), [router]);
  useEffect(start, []);
  useBackground();
  useEffect(() => { document.documentElement.lang = S.lang; }, [S.lang]);
  return (
    <>
      <Gate>{children}</Gate>
      <div className={`toast${S.toast.on ? ' on' : ''}`} id="toast" role="status">{S.toast.text}</div>
    </>
  );
}

/** What has to be done first, whichever address was opened: sign in, type the 2-step code, or make a company. */
function Gate({ children }: { children: ReactNode }) {
  const { S, V } = useBase();
  if (S.needCode) return <div id="A"><CodeScreen /></div>;
  if (!S.user || S.resetToken) return <div id="A"><SignIn /></div>;
  if (!S.orgId || S.setup) return <div id="A"><Setup /></div>;
  if (!V) return <div id="A"><div className="auth"><p className="lab">…</p></div></div>;
  return <OpenPage>{children}</OpenPage>;
}

/** The page at this address, in the design for this screen. A page this person may not open sends them to the first page. */
function OpenPage({ children }: { children: ReactNode }) {
  const { S, V, t } = useApp();
  const path = usePathname(), query = useSearchParams().toString();
  const address = `${path}?${query}`;
  const name = pageAt(path); // undefined: there is no such page, and app/not-found.tsx says so
  const allowed = !name || mayOpen(V, name);
  const how = useDirection(address, name ? trail(name).length : 1);

  useEffect(() => { if (!allowed) swapTo('home'); }, [allowed]);
  useEffect(closeSheet, [address]);
  const title = name ? t('pages')[name][0] : 'Giling';
  useEffect(() => { document.title = name ? `${title} · Giling` : title; }, [name, title]);

  const Design = S.mode === 'phone' ? PhoneApp : WebApp;
  return (
    <>
      <Design name={name} address={address} how={how}>{allowed && children}</Design>
      {S.photo && <PhotoViewer key={S.photo.id} {...S.photo} />}
    </>
  );
}

/** How a page comes in on the phone: a deeper one slides in from the right, back slides out, next to it fades. */
function useDirection(address: string, depth: number) {
  const [last, setLast] = useState({ address, depth, how: 'in-tab' });
  if (last.address === address) return last.how;
  const how = depth > last.depth ? 'in-push' : depth < last.depth ? 'in-pop' : 'in-tab';
  setLast({ address, depth, how });
  return how;
}
