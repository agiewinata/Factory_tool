'use client';

// The first page: today at every mill. The phone and the computer each have their own design for it.
import HomeScreen from '@/components/phone/HomeScreen';
import Overview from '@/components/web/Overview';
import { useApp } from '@/lib/store';

export default function HomePage() {
  const { S } = useApp();
  return S.mode === 'phone' ? <HomeScreen /> : <Overview />;
}
