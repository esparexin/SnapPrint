import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearFleetStatusCache, resetFleetStatusCacheForTests } from './printer-client.js';
import {
  publishStudioFleetSnapshot,
  resetStudioFleetStoreForTests,
  STUDIO_FLEET_POLL_INTERVAL_MS,
  StudioFleetStatusState,
  subscribeStudioFleetStatus,
} from './studio-fleet-store.js';

function createMockDocument(initialState: 'visible' | 'hidden' = 'visible') {
  const listeners = new Map<string, Set<() => void>>();
  return {
    visibilityState: initialState,
    addEventListener: vi.fn((event: string, cb: () => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
    }),
    removeEventListener: vi.fn((event: string, cb: () => void) => {
      listeners.get(event)?.delete(cb);
    }),
    emitVisibility(next: 'visible' | 'hidden') {
      this.visibilityState = next;
      for (const cb of listeners.get('visibilitychange') ?? []) cb();
    },
    listenerCount(event: string) {
      return listeners.get(event)?.size ?? 0;
    },
  };
}

function createFleetFetchMock(options?: { online?: boolean }) {
  const online = options?.online ?? true;
  return vi.fn(async (url: string) => {
    if (url.includes('/printers')) {
      return {
        ok: true,
        json: async () => ({
          printers: [
            {
              id: 'prn_1',
              studioId: 'std_1',
              name: 'HP LaserJet',
              driverName: 'HP Driver',
              role: 'primary',
              isColorSupported: false,
              supportedPaperSizes: ['A4'],
              status: online ? 'online' : 'offline',
              lastSeenAt: '2026-12-04T00:00:00.000Z',
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        devices: [
          {
            deviceId: 'dev_1',
            studioId: 'std_1',
            hostname: 'SHOP-PC',
            osPlatform: 'win32',
            agentVersion: '0.2.3',
            status: 'active',
            isOnline: online,
            lastHeartbeatAt: '2026-12-04T00:00:00.000Z',
            createdAt: '2026-12-04T00:00:00.000Z',
          },
        ],
      }),
    };
  });
}

async function flushPromises() {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
}

describe('Centralized Studio Fleet Store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    resetFleetStatusCacheForTests();
    resetStudioFleetStoreForTests();
  });

  afterEach(() => {
    resetStudioFleetStoreForTests();
    resetFleetStatusCacheForTests();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shares one fetch cycle across multiple subscribers without duplicate /devices calls', async () => {
    const doc = createMockDocument('visible');
    vi.stubGlobal('document', doc);
    const mockFetch = createFleetFetchMock({ online: true });

    const statesA: StudioFleetStatusState[] = [];
    const statesB: StudioFleetStatusState[] = [];

    const unsubA = subscribeStudioFleetStatus('std_1', (s) => statesA.push(s), {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const unsubB = subscribeStudioFleetStatus('std_1', (s) => statesB.push(s), {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await flushPromises();

    // Only 1 /printers + 1 /devices call for both subscribers combined
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(statesA.at(-1)?.isPcBound).toBe(true);
    expect(statesA.at(-1)?.status).toBe('connected');
    expect(statesB.at(-1)?.status).toBe('connected');

    // Advance one 30s interval -> still only 1 cycle (2 HTTP calls)
    await vi.advanceTimersByTimeAsync(STUDIO_FLEET_POLL_INTERVAL_MS);
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(4);

    unsubA();
    expect(doc.listenerCount('visibilitychange')).toBe(1);
    unsubB();
    expect(doc.listenerCount('visibilitychange')).toBe(0);
  });

  it('pauses polling when document is hidden and refreshes when visible again after interval', async () => {
    const doc = createMockDocument('visible');
    vi.stubGlobal('document', doc);
    const mockFetch = createFleetFetchMock({ online: true });

    const unsub = subscribeStudioFleetStatus('std_1', () => {}, {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(2);

    doc.emitVisibility('hidden');
    await vi.advanceTimersByTimeAsync(STUDIO_FLEET_POLL_INTERVAL_MS * 2);
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(2);

    doc.emitVisibility('visible');
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(4);

    unsub();
  });

  it('notifies subscribers when fleet snapshot is published or cache is invalidated', async () => {
    const doc = createMockDocument('visible');
    vi.stubGlobal('document', doc);
    const mockFetch = createFleetFetchMock({ online: false });
    vi.stubGlobal('fetch', mockFetch);

    const observed: StudioFleetStatusState[] = [];
    const unsub = subscribeStudioFleetStatus('std_1', (s) => observed.push(s), {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await flushPromises();
    expect(observed.at(-1)?.status).toBe('offline');

    publishStudioFleetSnapshot('std_1', {
      printers: [
        {
          id: 'prn_1',
          studioId: 'std_1',
          name: 'HP LaserJet',
          driverName: 'HP Driver',
          role: 'primary',
          isColorSupported: false,
          supportedPaperSizes: ['A4'],
          status: 'online',
          lastSeenAt: '2026-12-04T00:00:00.000Z',
        },
      ],
      devices: [
        {
          deviceId: 'dev_1',
          studioId: 'std_1',
          hostname: 'SHOP-PC',
          osPlatform: 'win32',
          agentVersion: '0.2.3',
          status: 'active',
          isOnline: true,
          lastHeartbeatAt: '2026-12-04T00:00:00.000Z',
          createdAt: '2026-12-04T00:00:00.000Z',
        },
      ],
    });
    expect(observed.at(-1)?.status).toBe('connected');

    clearFleetStatusCache();
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(4);

    unsub();
  });
});
