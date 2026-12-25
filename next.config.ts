import type { NextConfig } from 'next';

// Sent with everything. Pages get a stricter content policy on top, see proxy.ts.
const headers = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const config: NextConfig = {
  poweredByHeader: false,
  // Or every start writes an AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ['pg', '@electric-sql/pglite'],
  async headers() {
    return [
      { source: '/:path*', headers },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
    ];
  },
};

export default config;
