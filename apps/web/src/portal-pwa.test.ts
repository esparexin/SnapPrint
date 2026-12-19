import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isCacheablePortalAssetUrl,
  isPortalPwaPath,
  PORTAL_MANIFEST_PATH,
  PORTAL_SW_PATH,
  PORTAL_SW_SCOPE,
} from './portal-pwa';

describe('Portal-Scoped PWA Configuration', () => {
  it('defines portal manifest scoped strictly to /portal without affecting storefront', () => {
    const manifestPath = join(process.cwd(), 'apps/web/public/portal.webmanifest');
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      id: string;
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };

    expect(parsed.id).toBe('/portal');
    expect(parsed.start_url).toBe('/portal');
    expect(parsed.scope).toBe('/portal');
    expect(parsed.display).toBe('standalone');
    expect(parsed.name).toBe('SnapPrint Shop Portal');
    expect(parsed.icons.length).toBeGreaterThanOrEqual(2);
    expect(PORTAL_MANIFEST_PATH).toBe('/portal.webmanifest');
    expect(PORTAL_SW_PATH).toBe('/portal-sw.js');
    expect(PORTAL_SW_SCOPE).toBe('/portal');
  });

  it('registers SW path guard only for /portal routes', () => {
    expect(isPortalPwaPath('/portal')).toBe(true);
    expect(isPortalPwaPath('/portal/orders')).toBe(true);
    expect(isPortalPwaPath('/')).toBe(false);
    expect(isPortalPwaPath('/s/demo-shop')).toBe(false);
    expect(isPortalPwaPath('/admin')).toBe(false);
  });

  it('permits caching only on approved static assets and never authenticated APIs or HTML', () => {
    const origin = 'https://snap.palnadu.dev';
    expect(isCacheablePortalAssetUrl(`${origin}/_next/static/chunks/app.js`, 'GET', origin)).toBe(
      true
    );
    expect(isCacheablePortalAssetUrl(`${origin}/favicon/favicon-192.png`, 'GET', origin)).toBe(
      true
    );
    expect(isCacheablePortalAssetUrl(`${origin}/portal.webmanifest`, 'GET', origin)).toBe(true);

    expect(isCacheablePortalAssetUrl(`${origin}/portal`, 'GET', origin, 'navigate')).toBe(false);
    expect(isCacheablePortalAssetUrl(`${origin}/portal`, 'GET', origin)).toBe(false);
    expect(isCacheablePortalAssetUrl(`${origin}/auth/me`, 'GET', origin)).toBe(false);
    expect(isCacheablePortalAssetUrl(`${origin}/studios/s1/orders`, 'GET', origin)).toBe(false);
    expect(isCacheablePortalAssetUrl(`${origin}/studios/s1/documents/a1`, 'GET', origin)).toBe(
      false
    );
    expect(isCacheablePortalAssetUrl(`${origin}/studios/s1/payments/counter`, 'POST', origin)).toBe(
      false
    );
    expect(isCacheablePortalAssetUrl('https://snapprint.onrender.com/auth/me', 'GET', origin)).toBe(
      false
    );
  });

  it('enforces safe portal-sw.js behavior without background mutation queueing or auto skipWaiting', () => {
    const swSource = readFileSync(join(process.cwd(), 'apps/web/public/portal-sw.js'), 'utf8');
    expect(swSource).toContain("if (request.method !== 'GET') return;");
    expect(swSource).toContain('if (url.origin !== self.location.origin) return;');
    expect(swSource).toContain("event.data.type === 'SKIP_WAITING'");
    expect(swSource).not.toContain('/studios/');
    expect(swSource).toContain('cache.put(request, copy)');
    expect(swSource.indexOf('if (!isCacheablePublicAsset(url)) return;')).toBeLessThan(
      swSource.indexOf('cache.put(request, copy)')
    );
    expect(swSource).toContain("url.pathname.startsWith('/_next/static/')");
  });

  it('wires offline guards across counter payments, order actions, print queue, and topbar', () => {
    const counterModal = readFileSync(
      join(process.cwd(), 'apps/web/app/components/counter-payment-modal.tsx'),
      'utf8'
    );
    const queueActions = readFileSync(
      join(process.cwd(), 'apps/web/app/components/order-queue-actions.tsx'),
      'utf8'
    );
    const printRow = readFileSync(
      join(process.cwd(), 'apps/web/app/components/print-queue-row.tsx'),
      'utf8'
    );
    const rootLayout = readFileSync(join(process.cwd(), 'apps/web/app/layout.tsx'), 'utf8');
    const portalLayout = readFileSync(
      join(process.cwd(), 'apps/web/app/portal/layout.tsx'),
      'utf8'
    );

    expect(counterModal).toContain('useOnlineStatus');
    expect(queueActions).toContain('useOnlineStatus');
    expect(printRow).toContain('useOnlineStatus');
    expect(portalLayout).toContain("manifest: '/portal.webmanifest'");
    expect(rootLayout).not.toContain('<link rel="manifest" href="/site.webmanifest" />');
  });
});
