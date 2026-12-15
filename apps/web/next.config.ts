import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

function resolvePrintServiceVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), '../print-service/package.json');
    const altPath = path.resolve(process.cwd(), 'apps/print-service/package.json');
    const target = fs.existsSync(pkgPath) ? pkgPath : altPath;
    if (fs.existsSync(target)) {
      const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as { version?: string };
      if (parsed.version) return parsed.version.trim();
    }
  } catch {
    // Fallback below
  }
  return '0.2.9';
}

const PUBLIC_STATIC_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';
const PUBLIC_STATIC_ASSET_PATHS = [
  '/brand/:path*',
  '/favicon/:path*',
  '/favicon.ico',
  '/favicon.png',
  '/icon.png',
  '/apple-icon.png',
  '/site.webmanifest',
] as const;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_SERVICE_VERSION: resolvePrintServiceVersion(),
  },
  transpilePackages: ['@snapprint/contracts', '@snapprint/domain'],
  redirects: async () => [
    {
      source: '/why-snapprint',
      destination: '/why',
      permanent: true,
    },
    {
      source: '/workflow',
      destination: '/how-it-works',
      permanent: true,
    },
  ],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-DNS-Prefetch-Control', value: 'on' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    ...PUBLIC_STATIC_ASSET_PATHS.map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: PUBLIC_STATIC_CACHE_CONTROL }],
    })),
  ],
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
    };
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
      '.cjs': ['.cts', '.cjs'],
    };
    return config;
  },
};

export default nextConfig;
