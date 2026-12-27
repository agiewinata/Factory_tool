import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import Start from '@/components/Start';
import './globals.css';

export const metadata: Metadata = {
  description: 'Rice mill management: purchases, milling, sales, stock and profit for every mill.',
  icons: { icon: { url: '/icon.svg', type: 'image/svg+xml' }, apple: '/icon-192.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#000000' };

/** Around every page: components/Start.tsx signs the person in and shows the menu, and the page goes inside. The title is set there too. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body><Start>{children}</Start></body>
    </html>
  );
}
