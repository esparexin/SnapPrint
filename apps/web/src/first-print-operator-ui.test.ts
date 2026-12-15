import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { AdminPrinterConfigItem, StudioPrintRatesContract } from '@snapprint/contracts';
import { AdminPrinterConfigPanel } from '../app/admin/admin-printer-config-panel.js';
import { ShopPrintRatesFields } from '../app/components/shop-print-rates-fields.js';
import {
  computeClearedFirstPrintPrices,
  isPrinterFormDirty,
  validatePrintRatesBeforeSave,
} from './printer-config-form-helpers.js';
import { saveFullPrinterConfig } from './printer-custom-size-sync.js';
import { resetFleetStatusCacheForTests, StudioPrinter } from './printer-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const basePrinter: StudioPrinter = {
  id: 'prn_op_1',
  studioId: 'std_op_1',
  name: 'HP LaserJet',
  driverName: 'HP',
  role: 'primary',
  printMode: 'bw_only',
  isColorSupported: false,
  supportedPaperSizes: ['A4'],
  duplexSupport: 'supported',
  supportedDuplexSizes: ['A4'],
  status: 'online',
  isEnabled: true,
  printRates: {
    A4: {
      black_and_white: {
        singleSidedMinor: 200,
        doubleSidedMinor: 400,
        firstPrintSingleSidedMinor: 500,
        firstPrintDoubleSidedMinor: 800,
      },
    },
  },
  lastSeenAt: '2026-12-01T10:00:00.000Z',
};

describe('Operator Dashboard: First Print Pricing Configuration UI & Helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetFleetStatusCacheForTests();
  });

  it('renders optional first print inputs & helper text in Operator mode and hides them in Admin panel', () => {
    const operatorHtml = renderToStaticMarkup(
      React.createElement(ShopPrintRatesFields, {
        printRates: basePrinter.printRates!,
        supportedPaperSizes: ['A4'],
        supportsColor: false,
        supportsBlackAndWhite: true,
        supportsDuplex: true,
        onChange: vi.fn(),
      })
    );
    expect(operatorHtml).toContain('First print price (optional)');
    expect(operatorHtml).toContain('Leave empty to charge the regular price for every print.');
    expect(operatorHtml).toContain('value="5"');
    expect(operatorHtml).toContain('value="8"');

    const adminPrinter: AdminPrinterConfigItem = {
      id: 'prn_op_1',
      studioId: 'std_op_1',
      name: 'HP LaserJet',
      driverName: 'HP',
      role: 'primary',
      isColorSupported: false,
      printMode: 'bw_only',
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      assignmentType: 'agent_discovered',
      printRates: basePrinter.printRates,
      customPaperSizes: [],
      lastSeenAt: '2026-12-01T10:00:00.000Z',
    };
    const adminHtml = renderToStaticMarkup(
      React.createElement(AdminPrinterConfigPanel, {
        printer: adminPrinter,
        saving: false,
        onSave: vi.fn(),
        onCreateCustomSize: vi.fn(),
        onToggleCustomSize: vi.fn(),
        onDeleteCustomSize: vi.fn(),
      })
    );
    expect(adminHtml).not.toContain('First print price (optional)');
    expect(adminHtml).not.toContain('Leave empty to charge the regular price');
  });

  it('shows inline floor error and blocks invalid first print prices < regular price', () => {
    const invalidRates: StudioPrintRatesContract = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 100,
        },
      },
    };
    const html = renderToStaticMarkup(
      React.createElement(ShopPrintRatesFields, {
        printRates: invalidRates,
        supportedPaperSizes: ['A4'],
        supportsColor: false,
        supportsBlackAndWhite: true,
        supportsDuplex: false,
        onChange: vi.fn(),
      })
    );
    expect(html).toContain('Must be at least ₹2.00.');
    expect(validatePrintRatesBeforeSave(invalidRates)).toContain('greater than or equal');
  });

  it('tracks dirty state, detects cleared optional fields, and sends clearFirstPrintPrices on save', async () => {
    const initial = basePrinter.printRates!;
    const cleared: StudioPrintRatesContract = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
        },
      },
    };
    expect(isPrinterFormDirty(['A4'], ['A4'], cleared, initial, [], [])).toBe(true);
    expect(computeClearedFirstPrintPrices(initial, cleared)).toEqual([
      { paperSize: 'A4', colorMode: 'black_and_white', side: 'single_sided' },
      { paperSize: 'A4', colorMode: 'black_and_white', side: 'double_sided' },
    ]);

    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    let capturedBody: Record<string, unknown> | null = null;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(JSON.stringify({ success: true, printer: basePrinter }), {
          status: 200,
        });
      })
    );

    await saveFullPrinterConfig(
      'std_op_1',
      basePrinter,
      [],
      [],
      ['A4'],
      cleared,
      undefined,
      'bw_only'
    );
    expect(capturedBody).toMatchObject({
      printRates: cleared,
      clearFirstPrintPrices: [
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'single_sided' },
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'double_sided' },
      ],
    });
  });
});
