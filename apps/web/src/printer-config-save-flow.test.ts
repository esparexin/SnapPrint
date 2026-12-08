import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { CustomPaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { PaperSizeTile } from '../app/components/paper-size-tile.js';
import { PrinterConfigEditor } from '../app/components/printer-config-editor.js';
import { PrinterRowStatusControls } from '../app/components/printer-row-status-controls.js';
import { ShopPrintRatesFields } from '../app/components/shop-print-rates-fields.js';
import {
  applyCustomSizeDraft,
  isPrinterFormDirty,
  saveFullPrinterConfig,
} from './printer-custom-size-sync.js';
import { resetFleetStatusCacheForTests, StudioPrinter } from './printer-client.js';
import { clearPaperSizesCache } from './printer-capability-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

function findNodes(
  node: React.ReactNode,
  tag: string
): React.ReactElement<Record<string, unknown>>[] {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap((n) => findNodes(n, tag));
  const el = node as React.ReactElement<Record<string, unknown>>;
  return [
    ...(el.type === tag ? [el] : []),
    ...findNodes(el.props?.children as React.ReactNode, tag),
  ];
}

const colorPrinter: StudioPrinter = {
  id: 'prn_color_1',
  studioId: 'std_1',
  name: 'Epson EcoTank L805',
  driverName: 'Epson L805',
  role: 'primary',
  printMode: 'both',
  isColorSupported: true,
  supportedPaperSizes: ['A4', 'A3'],
  duplexSupport: 'supported',
  supportedDuplexSizes: ['A4', 'A3'],
  status: 'online',
  isEnabled: true,
  lastSeenAt: '2026-12-01T10:00:00.000Z',
};

describe('Printer Config Save, Print Type Draft, and Tile Controls (#209)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetFleetStatusCacheForTests();
    clearPaperSizesCache();
  });

  it('stages printMode via onPrintModeChange without calling onConfigPatch, while preserving role and enablement', () => {
    const onPrintModeChange = vi.fn();
    const onConfigPatch = vi.fn();
    const tree = PrinterRowStatusControls({
      printer: colorPrinter,
      isOnline: true,
      isLocked: false,
      isUpdating: false,
      draftPrintMode: 'bw_only',
      onPrintModeChange,
      onConfigPatch,
    });

    const selects = findNodes(tree, 'select');
    const modeSelect = selects.find((s) => s.props.id === 'printer-mode-prn_color_1')!;
    const roleSelect = selects.find((s) => s.props.id === 'printer-role-prn_color_1')!;

    expect(modeSelect.props.value).toBe('bw_only');
    (modeSelect.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: 'color_only' },
    });
    expect(onPrintModeChange).toHaveBeenCalledWith('prn_color_1', 'color_only');
    expect(onConfigPatch).not.toHaveBeenCalled();

    (roleSelect.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: 'backup' },
    });
    expect(onConfigPatch).toHaveBeenCalledWith('prn_color_1', { role: 'backup' });
  });

  it('detects dirty state for printMode, sizes, rates and clears when reverted to original', () => {
    const initialRates: StudioPrintRatesContract = {
      A4: {
        black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 },
        color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
      },
    };
    const swappedKeyOrderRates: StudioPrintRatesContract = {
      A4: {
        color: { doubleSidedMinor: 1800, singleSidedMinor: 1000 },
        black_and_white: { doubleSidedMinor: 300, singleSidedMinor: 200 },
      },
    };
    const custom: CustomPaperSize[] = [];
    const check = (
      sizes: readonly ('A4' | 'A3')[] = ['A4', 'A3'],
      rates = initialRates,
      mode: 'both' | 'bw_only' = 'both'
    ) => isPrinterFormDirty(sizes, ['A4', 'A3'], rates, initialRates, custom, custom, mode, 'both');

    expect(check(['A4', 'A3'], swappedKeyOrderRates, 'both')).toBe(false);
    expect(check(['A4', 'A3'], initialRates, 'bw_only')).toBe(true);
    expect(check(['A4', 'A3'], initialRates, 'both')).toBe(false);
    expect(check(['A3', 'A4'], initialRates, 'both')).toBe(false);
  });

  it('saves printMode, supportedPaperSizes, and printRates together in one PATCH request', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    let capturedBody: Record<string, unknown> | null = null;
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ success: true, printer: colorPrinter }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const bwPrinter: StudioPrinter = { ...colorPrinter, printMode: 'bw_only' };
    await saveFullPrinterConfig(
      'std_1',
      bwPrinter,
      [],
      [],
      ['A4', 'A3'],
      {
        A4: {
          black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 },
          color: { singleSidedMinor: 1100, doubleSidedMinor: 1900 },
        },
        A3: {
          black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 800 },
        },
      },
      undefined,
      'both'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(capturedBody).toMatchObject({
      printMode: 'both',
      supportedPaperSizes: ['A4', 'A3'],
      supportedDuplexSizes: ['A4', 'A3'],
      printRates: {
        A4: {
          black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 },
          color: { singleSidedMinor: 1100, doubleSidedMinor: 1900 },
        },
        A3: {
          black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 800 },
        },
      },
    });
  });

  it('separates selected tile body (focuses rates) from × control (removes size)', () => {
    const onToggle = vi.fn();
    const onSelectActive = vi.fn();
    const tree = PaperSizeTile({
      size: 'A3',
      label: 'A3',
      dimensions: '297 × 420 mm',
      isSelected: true,
      isActive: false,
      onToggle,
      onSelectActive,
    });

    const buttons = findNodes(tree, 'button');
    expect(buttons).toHaveLength(2);
    const bodyBtn = buttons.find((b) => String(b.props['aria-label']).startsWith('Edit rates'))!;
    const removeBtn = buttons.find((b) => String(b.props['aria-label']).startsWith('Remove A3'))!;

    (bodyBtn.props.onClick as () => void)();
    expect(onSelectActive).toHaveBeenCalledWith('A3');
    expect(onToggle).not.toHaveBeenCalled();

    (removeBtn.props.onClick as () => void)();
    expect(onToggle).toHaveBeenCalledWith('A3');
    expect(onSelectActive).toHaveBeenCalledTimes(1);
  });

  it('shows active custom or standard size name and dimensions near rate inputs without duplicate tabs', () => {
    const draft = applyCustomSizeDraft(
      'std_1',
      'prn_color_1',
      { name: '12x18 Art', width: 12, height: 18, unit: 'in' },
      [],
      ['A4']
    );
    const html = renderToStaticMarkup(
      React.createElement(ShopPrintRatesFields, {
        printRates: {},
        supportedPaperSizes: draft.sizes,
        activeSize: draft.activeSizeId,
        hideSizeSelector: true,
        customSizes: draft.customSizes,
        onChange: vi.fn(),
      })
    );

    expect(html).toContain('12x18 Art Rates');
    expect(html).toContain('Dimensions: 12 × 18 in');
    expect(html).not.toContain('aria-label="Supported Paper Sizes"');
  });

  it('renders ONE Save Changes button below Paper Sizes & Print Rates without duplicate size tabs', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrinterConfigEditor, {
        studioId: 'std_1',
        printer: colorPrinter,
        studioRates: {},
      })
    );
    expect(html).toContain('A4 Rates');
    expect(html).toContain('Dimensions: 210 × 297 mm');
    expect(html).not.toContain('aria-label="Supported Paper Sizes"');
    expect(html).not.toContain('>Save<');
    expect(html).toContain('>Save Changes<');
    expect(html.indexOf('Paper Sizes &amp; Print Rates')).toBeLessThan(
      html.indexOf('>Save Changes<')
    );
  });
});
