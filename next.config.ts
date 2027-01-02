import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';

/** npm run demo: the app with the sample mill and no database, built in its own folder. */
const demo = process.env.GILING_PREVIEW === '1';

/** This computer's own addresses on the Wi-Fi, so a phone on the same network can open the app while you work on it. */
const wifi = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a!.address);

/** Safety headers on every answer. The rules for scripts are put in each page by scripts/finish-build.mjs. */
const SAFETY = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'", // no other site may show the app inside its own page
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', // other sites never see the addresses in here (a "new password" link holds a key)
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(self)',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

const config: NextConfig = {
  distDir: demo ? '.next-demo' : '.next',
  env: { NEXT_PUBLIC_PREVIEW: demo ? '1' : '' },
  allowedDevOrigins: wifi,
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false, // AGENTS.md is written by hand,
  experimental: { agentUpgrade: false }, // so Next.js adds nothing to it
  headers: async () => [
    { source: '/:path*', headers: Object.entries(SAFETY).map(([key, value]) => ({ key, value })) },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, // so a new version reaches the phones at once
  ],
};
export default config;
