import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('Public Static Asset Cache Policy', () => {
  it('sets conservative public cache headers only on static brand, icon, and manifest assets', async () => {
    const headerRules = (await nextConfig.headers?.()) ?? [];
    const expectedPaths = [
      '/brand/:path*',
      '/favicon/:path*',
      '/favicon.ico',
      '/favicon.png',
      '/icon.png',
      '/apple-icon.png',
      '/site.webmanifest',
    ];

    for (const path of expectedPaths) {
      const rule = headerRules.find((entry) => entry.source === path);
      expect(rule).toBeDefined();
      expect(rule?.headers).toEqual([
        {
          key: 'Cache-Control',
          value: 'public, max-age=86400, stale-while-revalidate=604800',
        },
      ]);
    }

    const dynamicSources = headerRules.filter(
      (entry) =>
        entry.source.startsWith('/s/') ||
        entry.source.startsWith('/portal') ||
        entry.source.startsWith('/admin') ||
        entry.source.startsWith('/api')
    );
    expect(dynamicSources).toEqual([]);
  });
});
