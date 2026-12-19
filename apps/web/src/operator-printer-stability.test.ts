import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomPaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests.js';
import {
  buildFallbackServerSignature,
  buildPrinterFormServerSignature,
  saveFullPrinterConfig,
} from './printer-custom-size-sync.js';
import { buildInitialPrinterFormState } from './printer-config-form-helpers.js';
import { StudioPrinter } from './printer-client.js';
import { RequestStore, resetAuthenticatedRequests } from './request-store.js';

describe('Operator Printer Request & Form Stability (apps/web)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetAuthenticatedRequests(true);
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
  });

  afterEach(() => {
    resetAuthenticatedRequests(true);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('stops automatic background polling in RequestStore when a request returns 401 session expiry', async () => {
    const store = new RequestStore();
    const key = operatorRequestKey('std_1', 'fleet');
    let attempts = 0;
    const load = vi.fn(async () => {
      attempts += 1;
      const err = new Error('Unauthorized') as Error & { statusCode: number };
      err.statusCode = 401;
      throw err;
    });

    const unsub = store.subscribe(
      key,
      load,
      { staleMs: STUDIO_RECONCILE_MS, pollMs: STUDIO_RECONCILE_MS },
      () => {}
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(attempts).toBe(1);

    // Advancing 10 minutes must NOT keep hammering 401
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(attempts).toBe(1);

    unsub();
    store.clear([]);
  });

  const SAMPLE_PRINTER: StudioPrinter = {
    id: 'prn_1',
    studioId: 'std_1',
    name: 'HP LaserJet',
    driverName: 'HP Driver',
    role: 'primary',
    printMode: 'bw_only',
    isColorSupported: false,
    supportedPaperSizes: ['A4'],
    duplexSupport: 'supported',
    status: 'online',
    lastSeenAt: '2026-12-19T00:00:00.000Z',
  };
  const makeCustom = (id: string): CustomPaperSize => ({
    id,
    studioId: 'std_1',
    printerId: 'prn_1',
    name: '4x6',
    width: 4,
    height: 6,
    unit: 'in',
    isEnabled: true,
    createdAt: '2026-12-19T00:00:00.000Z',
    updatedAt: '2026-12-19T00:00:00.000Z',
  });

  it('keeps server snapshot signature stable across background poll object clones', () => {
    const rates: StudioPrintRatesContract = {
      A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
    };
    const printerA: StudioPrinter = { ...SAMPLE_PRINTER, printRates: rates };
    const printerB: StudioPrinter = {
      ...printerA,
      lastSeenAt: '2026-12-19T00:00:30.000Z',
      printRates: { A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } } },
    };
    const customA = [makeCustom('cps_1')];
    const customB = customA.map((c) => ({ ...c }));
    expect(
      buildPrinterFormServerSignature(printerA.id, buildInitialPrinterFormState(printerA), customA)
    ).toBe(
      buildPrinterFormServerSignature(printerB.id, buildInitialPrinterFormState(printerB), customB)
    );
    expect(buildFallbackServerSignature(['A4'], rates)).toBe(
      buildFallbackServerSignature(['A4'], printerB.printRates!)
    );
  });

  it('coalesces saveFullPrinterConfig invalidations so intermediate custom size edits do not burst fleet/paper-sizes fetches', async () => {
    const fetchCalls: string[] = [];
    const mockFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const pathname = new URL(String(input), 'http://localhost:3001').pathname;
      fetchCalls.push(`${init?.method || 'GET'} ${pathname}`);
      if (pathname.endsWith('/paper-sizes') && init?.method === 'POST') {
        return new Response(JSON.stringify(makeCustom('cps_created_1')), { status: 201 });
      }
      if (pathname.endsWith('/paper-sizes')) {
        return new Response(JSON.stringify({ standard: [], custom: [], enabledSizes: ['A4'] }));
      }
      if (pathname.endsWith('/printers')) return new Response(JSON.stringify({ printers: [] }));
      if (pathname.endsWith('/devices')) return new Response(JSON.stringify({ devices: [] }));
      return new Response(JSON.stringify({ success: true, printer: { id: 'prn_1' } }));
    });
    vi.stubGlobal('fetch', mockFetch);

    const { browserRequests } = await import('./request-store.js');
    const noop = () => {};
    const unsubFleet = browserRequests.subscribe(
      operatorRequestKey('std_1', 'fleet'),
      async () => (
        await fetch('http://localhost:3001/studios/std_1/printers'),
        await fetch('http://localhost:3001/studios/std_1/devices'),
        {}
      ),
      { staleMs: STUDIO_RECONCILE_MS },
      noop
    );
    const unsubSizes = browserRequests.subscribe(
      operatorRequestKey('std_1', 'paper-sizes', ''),
      async () => (await fetch('http://localhost:3001/studios/std_1/paper-sizes'), {}),
      { staleMs: STUDIO_RECONCILE_MS },
      noop
    );
    await vi.advanceTimersByTimeAsync(0);
    fetchCalls.length = 0;

    const rates = {
      A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
      cps_draft_1: { black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 800 } },
    };
    await saveFullPrinterConfig(
      'std_1',
      SAMPLE_PRINTER,
      [],
      [makeCustom('cps_draft_1')],
      ['A4', 'cps_draft_1' as never],
      rates,
      undefined,
      'bw_only'
    );
    await vi.advanceTimersByTimeAsync(150);

    // Exactly 1 POST paper-sizes + 1 PATCH configuration + 1 coalesced GET fleet + 1 GET paper-sizes
    expect(fetchCalls).toEqual([
      'POST /studios/std_1/paper-sizes',
      'PATCH /studios/std_1/printers/prn_1/configuration',
      'GET /studios/std_1/paper-sizes',
      'GET /studios/std_1/printers',
      'GET /studios/std_1/devices',
    ]);

    unsubFleet();
    unsubSizes();
  });

  it('keeps usePrinterFleetData loading=false during background fetching', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const hookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/hooks/use-printer-fleet-data.ts'),
      'utf8'
    );
    expect(hookSrc).toContain('loading: fleet.loading || sizes.loading,');
    expect(hookSrc).toContain('refreshing: fleet.fetching || sizes.fetching,');
    const { browserRequests } = await import('./request-store.js');
    const fleetKey = operatorRequestKey('std_1', 'fleet');
    let finishSecond!: (val: { printers: unknown[]; devices: unknown[]; allowance: null }) => void;
    let calls = 0;
    const unsub = browserRequests.subscribe(
      fleetKey,
      () =>
        ++calls === 1
          ? Promise.resolve({ printers: [], devices: [], allowance: null })
          : new Promise((r) => (finishSecond = r)),
      { staleMs: STUDIO_RECONCILE_MS, pollMs: STUDIO_RECONCILE_MS },
      () => {}
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(browserRequests.snapshot(fleetKey).data).toBeDefined();
    await vi.advanceTimersByTimeAsync(STUDIO_RECONCILE_MS);
    expect(browserRequests.snapshot(fleetKey).fetching).toBe(true);
    expect(browserRequests.snapshot(fleetKey).data).toBeDefined();
    finishSecond({ printers: [], devices: [], allowance: null });
    await vi.advanceTimersByTimeAsync(0);
    expect(browserRequests.snapshot(fleetKey).fetching).toBe(false);
    unsub();
  });
});
