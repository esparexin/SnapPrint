import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCurrentUser, logoutOperator, resetAuthClientStateForTests } from './auth-client.js';
import { clearPaperSizesCache, fetchStudioPaperSizes } from './printer-capability-client.js';
import { fetchStudioFleetStatus, resetFleetStatusCacheForTests } from './printer-client.js';
import { resetStudioFleetStoreForTests, subscribeStudioFleetStatus } from './studio-fleet-store.js';
import {
  clearStudioCache,
  clearStudioMetricsCache,
  fetchStudio,
  fetchStudioMetrics,
} from './workspace-client.js';

const SAMPLE_AUTH = {
  user: {
    id: 'usr_1',
    email: 'owner@studio.com',
    name: 'Owner',
    status: 'active' as const,
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  },
  memberships: [
    {
      userId: 'usr_1',
      studioId: 'std_208',
      role: 'studio_owner' as const,
      status: 'active' as const,
      createdAt: '2026-12-08T00:00:00.000Z',
    },
  ],
};

const jsonOk = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

describe('Operator Portal Request Deduplication & Session Stability (Issue #208)', () => {
  beforeEach(() => {
    resetAuthClientStateForTests();
    resetFleetStatusCacheForTests();
    resetStudioFleetStoreForTests();
    clearPaperSizesCache('std_208');
    clearStudioCache();
    clearStudioMetricsCache('std_208');
  });

  afterEach(() => {
    resetAuthClientStateForTests();
    resetStudioFleetStoreForTests();
    resetFleetStatusCacheForTests();
    clearPaperSizesCache('std_208');
    clearStudioCache();
    clearStudioMetricsCache('std_208');
    vi.unstubAllGlobals();
  });

  it('keeps PortalPage callbacks stable and decouples useOperatorSession from parent re-renders', () => {
    const portalPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/portal/page.tsx'),
      'utf8'
    );
    expect(portalPageSrc).toContain('useCallback(');
    expect(portalPageSrc).toContain('onStudioReadyChange={handleStudioReadyChange}');
    expect(portalPageSrc).toContain('onAuthChange={handleAuthChange}');

    const sessionHookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/hooks/use-operator-session.ts'),
      'utf8'
    );
    expect(sessionHookSrc).toContain('onAuthChangeRef');
    expect(sessionHookSrc).toContain('sessionEpochRef');
    expect(sessionHookSrc).toContain('redirectingRef');
    expect(sessionHookSrc).toContain('if (!authRef.current) setLoading(true)');
  });

  it('consolidates fleet polling in studio-fleet-store without duplicate interval in usePrinterFleetData', () => {
    const fleetHookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/hooks/use-printer-fleet-data.ts'),
      'utf8'
    );
    expect(fleetHookSrc).toContain('studioFleetRequest');
    expect(fleetHookSrc).not.toContain('setInterval');

    const kpiHookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/hooks/use-studio-kpis.ts'),
      'utf8'
    );
    expect(kpiHookSrc).toContain('useServerRequest');
  });

  it('issues only one request per required endpoint when concurrent portal consumers mount for printer_setup', async () => {
    const counts = new Map<string, number>();
    const sampleStudio = {
      id: 'std_208',
      slug: 'studio-208',
      name: 'Studio 208',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false, isAcceptingOrders: true },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const pathname = new URL(String(input)).pathname;
      counts.set(pathname, (counts.get(pathname) ?? 0) + 1);
      if (pathname === '/auth/me') return jsonOk(SAMPLE_AUTH);
      if (pathname === '/studios/std_208/metrics') {
        return jsonOk({
          todayOrdersCount: 2,
          todayPaidCollectionsMinor: 5000,
          pendingOrdersCount: 1,
          printVolume: { bwPages: 10, colorPages: 0, totalSheets: 5 },
          currency: 'INR',
        });
      }
      if (pathname === '/studios/std_208') {
        return jsonOk({ studio: sampleStudio, role: 'studio_owner', permissions: ['view_orders'] });
      }
      if (pathname === '/studios/std_208/printers') return jsonOk({ printers: [] });
      if (pathname === '/studios/std_208/devices') return jsonOk({ devices: [] });
      if (pathname === '/studios/std_208/paper-sizes') {
        return jsonOk({ standard: [], custom: [], enabledSizes: ['A4'] });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal('fetch', mockFetch);

    // Simulate concurrent portal consumers mounting on /portal?tab=printer_setup
    const unsubA = subscribeStudioFleetStatus('std_208', () => {});
    const unsubB = subscribeStudioFleetStatus('std_208', () => {});
    const unsubC = subscribeStudioFleetStatus('std_208', () => {});

    await Promise.all([
      fetchCurrentUser(),
      fetchCurrentUser(),
      fetchStudioMetrics('std_208'),
      fetchStudioMetrics('std_208'),
      fetchStudio('std_208'),
      fetchStudio('std_208'),
      fetchStudio('std_208'),
      fetchStudioFleetStatus('std_208'),
      fetchStudioPaperSizes('std_208'),
    ]);

    unsubA();
    unsubB();
    unsubC();

    expect(Object.fromEntries(counts)).toEqual({
      '/auth/me': 1,
      '/studios/std_208/metrics': 1,
      '/studios/std_208': 1,
      '/studios/std_208/printers': 1,
      '/studios/std_208/devices': 1,
      '/studios/std_208/paper-sizes': 1,
    });
  });

  it('deduplicates concurrent fetchCurrentUser calls, keeps sequential no-store checks, and discards stale auth after logout', async () => {
    let calls = 0;
    let resolveFirst!: (res: Response) => void;
    const mockFetch = vi.fn<
      (input: string | URL | Request, init?: RequestInit) => Promise<Response>
    >((input) => {
      if (String(input).endsWith('/auth/logout')) return Promise.resolve(jsonOk({ message: 'ok' }));
      calls += 1;
      if (calls === 1 || calls === 3) {
        return new Promise<Response>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve(jsonOk(SAMPLE_AUTH));
    });
    vi.stubGlobal('fetch', mockFetch);

    // Concurrent calls share 1 fetch with cache: no-store
    const p1 = fetchCurrentUser();
    const p2 = fetchCurrentUser();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][1]).toMatchObject({ cache: 'no-store', credentials: 'include' });
    resolveFirst(jsonOk(SAMPLE_AUTH));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1?.user.id).toBe('usr_1');
    expect(r2?.user.id).toBe('usr_1');

    // Sequential check triggers a fresh no-store fetch
    expect((await fetchCurrentUser())?.user.id).toBe('usr_1');
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // Logout while /auth/me is in flight prevents stale auth restoration
    const pendingMe = fetchCurrentUser();
    await logoutOperator(mockFetch as unknown as typeof fetch);
    resolveFirst(jsonOk(SAMPLE_AUTH));
    expect(await pendingMe).toBeNull();
  });
});
