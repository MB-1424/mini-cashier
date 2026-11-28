import path from 'node:path';
import type { NextConfig } from 'next';

// The app lives in a workspace: tracing and Turbopack must see the repository root.
const repositoryRoot = path.join(import.meta.dirname, '..', '..');

// SEC-10: baseline security headers, set once for every response.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  typedRoutes: true,
  outputFileTracingRoot: repositoryRoot,
  turbopack: { root: repositoryRoot },
  // The shared workspace packages are TypeScript source; Next.js compiles them with the app.
  transpilePackages: ['@mini-cashier/contracts', '@mini-cashier/money'],
  headers: () => Promise.resolve([{ source: '/:path*', headers: securityHeaders }]),
};

export default nextConfig;
