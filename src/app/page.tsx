'use client';

// The first page: today at the open mill. The phone and the computer each have their own design for it.
import HomeScreen from '@/components/phone/HomeScreen';
import WebHome from '@/components/web/WebHome';
import { useApp } from '@/lib/store';

export default function HomePage() {
  const { S } = useApp();
  return S.mode === 'phone' ? <HomeScreen /> : <WebHome />;
}
