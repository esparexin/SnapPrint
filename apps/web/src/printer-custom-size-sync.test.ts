import { afterEach, describe, expect, it, vi } from 'vitest';
import { CustomPaperSize } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import {
  buildAdminUpdatePayload,
  buildInitialAdminRates,
} from '../app/admin/admin-printer-selects.js';
import { resetFleetStatusCacheForTests, StudioPrinter } from './printer-client.js';
import { clearPaperSizesCache, fetchStudioPaperSizes } from './printer-capability-client.js';
import {
  buildInitialPrinterFormState,
  sanitizeRatesForPrinter,
  saveFullPrinterConfig,
} from './printer-custom-size-sync.js';
import { fetchStudio } from './workspace-client.js';
import { clearStudioCache } from './workspace-client.js';

describe('Printer Configuration Form State, Sanitization & Retry Idempotency (apps/web)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetFleetStatusCacheForTests();
    clearPaperSizesCache('std_208');
    clearStudioCache();
  });

  const monoNewPrinter: StudioPrinter = {
    id: 'prn_mono_new',
    studioId: 'std_new_1',
    name: 'HP LaserJet 1020',
    driverName: 'HP 1020',
    role: 'primary',
    printMode: 'bw_only',
    isColorSupported: false,
    supportedPaperSizes: ['A4'],
    duplexSupport: 'unsupported',
    status: 'online',
    lastSeenAt: new Date().toISOString(),
  };

  it('strips color keys when initializing newly added monochrome printer from studio or default rates', () => {
    const fromDefaults = buildInitialPrinterFormState(monoNewPrinter, undefined);
    expect(fromDefaults.initialSizes).toEqual(['A4']);
    for (const entry of Object.values(fromDefaults.initialRates)) {
      expect(entry.color).toBeUndefined();
      expect(entry.black_and_white).toBeDefined();
    }

    const fromStudioWithColor = buildInitialPrinterFormState(
      monoNewPrinter,
      DEFAULT_DOCUMENT_PRINT_RATES
    );
    expect(fromStudioWithColor.initialRates.A4?.color).toBeUndefined();
    expect(fromStudioWithColor.initialRates.A4?.black_and_white?.doubleSidedMinor).toBe(400);
  });

  it('sanitizes admin printer rates for monochrome hardware without leaking color rates', () => {
    const initAdmin = buildInitialAdminRates({
      id: 'prn_adm_mono',
      studioId: 'std_1',
      name: 'Mono Admin',
      driverName: 'Generic',
      role: 'primary',
      isColorSupported: false,
      printMode: 'bw_only',
      supportedPaperSizes: ['A4', 'legal'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'unverified',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      assignmentType: 'agent_discovered',
      customPaperSizes: [],
      lastSeenAt: new Date().toISOString(),
    });
    expect(initAdmin.A4?.color).toBeUndefined();

    const payload = buildAdminUpdatePayload(
      {
        isEnabled: true,
        role: 'primary',
        isColor: false,
        printMode: 'both',
        duplexSupport: 'supported',
      },
      ['A4'],
      ['A4', 'A3'],
      DEFAULT_DOCUMENT_PRINT_RATES
    );
    expect(payload.printMode).toBe('bw_only');
    expect(payload.supportedDuplexSizes).toEqual(['A4']);
    expect(payload.printRates?.A4?.color).toBeUndefined();
  });

  it('creates custom sizes before deletes and reconciles IDs across partial failure and retry', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    const ops: string[] = [];
    let failDelete = true;
    let deletedOnServer = false;
    let failPatch = true;
    const old: CustomPaperSize = {
      id: 'cps_old_1',
      studioId: 'std_new_1',
      printerId: 'prn_mono_new',
      name: 'Old',
      width: 10,
      height: 12,
      unit: 'in',
      isEnabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const jsonRes = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        if (u.endsWith('/paper-sizes') && init?.method === 'POST') {
          ops.push('create');
          return jsonRes({ ...old, id: 'cps_created_1', name: '12x18 Poster' }, 201);
        }
        if (u.includes('/paper-sizes/cps_old_1') && init?.method === 'DELETE') {
          if (failDelete) {
            ops.push('delete');
            failDelete = false;
            return jsonRes({ message: 'Delete failed' }, 500);
          }
          if (deletedOnServer) {
            ops.push('delete-404');
            return jsonRes({ message: 'Not found' }, 404);
          }
          deletedOnServer = true;
          ops.push('delete');
          return jsonRes({ success: true, id: 'cps_old_1' });
        }
        if (u.endsWith('/configuration') && init?.method === 'PATCH') {
          ops.push('patch');
          if (failPatch) {
            failPatch = false;
            return jsonRes({ message: 'Transient error' }, 500);
          }
          return jsonRes({ success: true, printer: monoNewPrinter });
        }
        throw new Error(`Unexpected fetch ${u}`);
      })
    );
    let draftCustom: CustomPaperSize[] = [{ ...old, id: 'cps_draft_abc', name: '12x18 Poster' }];
    let sizes = ['A4', 'A3', 'cps_draft_abc'] as StudioPrinter['supportedPaperSizes'];
    let rates = sanitizeRatesForPrinter(DEFAULT_DOCUMENT_PRINT_RATES, monoNewPrinter);
    const syncState = (s: {
      customSizes: CustomPaperSize[];
      finalSizes: StudioPrinter['supportedPaperSizes'];
      finalRates: StudioPrinter['printRates'];
    }) => {
      draftCustom = s.customSizes;
      sizes = s.finalSizes;
      rates = s.finalRates ?? rates;
    };
    await expect(
      saveFullPrinterConfig(
        'std_new_1',
        monoNewPrinter,
        [old],
        draftCustom,
        sizes,
        rates,
        syncState
      )
    ).rejects.toThrow('Delete failed');
    expect(ops).toEqual(['create', 'delete']);
    expect(draftCustom[0].id).toBe('cps_created_1');
    expect(sizes).toEqual(['A4', 'A3', 'cps_created_1']);
    await expect(
      saveFullPrinterConfig(
        'std_new_1',
        monoNewPrinter,
        [old],
        draftCustom,
        sizes,
        rates,
        syncState
      )
    ).rejects.toThrow('Transient error');
    await saveFullPrinterConfig('std_new_1', monoNewPrinter, [old], draftCustom, sizes, rates);
    expect(ops).toEqual(['create', 'delete', 'delete', 'patch', 'delete-404', 'patch']);
  });

  it('loads studio context and paper sizes independently for printer setup', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('/printers'))
        return new Response(JSON.stringify({ printers: [] }), { status: 200 });
      if (u.endsWith('/devices'))
        return new Response(JSON.stringify({ devices: [] }), { status: 200 });
      if (u.endsWith('/paper-sizes')) {
        return new Response(
          JSON.stringify({ standard: [], custom: [], enabledSizes: ['A4', 'A3'] }),
          { status: 200 }
        );
      }
      if (u.endsWith('/studios/std_null_test')) {
        return new Response(
          JSON.stringify({
            studio: {
              id: 'std_null_test',
              slug: 'null-test',
              name: 'Null Test Shop',
              status: 'active',
              settings: { currency: 'INR', autoApproveOrders: false },
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            role: 'studio_owner',
            permissions: [],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch ${u}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const [studio, sizes] = await Promise.all([
      fetchStudio('std_null_test'),
      fetchStudioPaperSizes('std_null_test'),
    ]);
    expect(studio.studio.id).toBe('std_null_test');
    expect(sizes.enabledSizes).toEqual(['A4', 'A3']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
