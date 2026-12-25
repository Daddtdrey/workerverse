import type { NextConfig } from 'next';

// Fail the deployment with a clear reason, rather than putting a broken site online.
if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL)
  throw new Error('No database is connected. In Vercel, open Storage, add Turso, connect it to this project, then redeploy.');

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default config;
