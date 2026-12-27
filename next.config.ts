import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';

const preview = process.env.GILING_PREVIEW === '1';
const env = process.env;

/** This computer's own addresses on the Wi-Fi, so a phone on the same network can open the app while you work on it. */
const wifi = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a!.address);

const config: NextConfig = {
  // No server of our own: `npm run build` makes plain files in out/ that any web host can serve.
  output: 'export',
  // The stand-alone preview (npm run build:preview) opens from any folder, so its paths are relative.
  ...(preview ? { distDir: 'dist-preview', assetPrefix: '.' } : {}),
  allowedDevOrigins: wifi,
  devIndicators: false,
  // The two values from .env. The old names (VITE_...) still work, so an existing .env needs no change.
  env: preview
    ? { NEXT_PUBLIC_PREVIEW: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://preview.invalid', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'preview' }
    : {
        NEXT_PUBLIC_PREVIEW: '',
        NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL || '',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '',
      },
};
export default config;
