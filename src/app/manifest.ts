import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

/** What a phone needs to install Giling like a normal app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Giling',
    short_name: 'Giling',
    description: 'Rice mill management',
    lang: 'id',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#000000',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
