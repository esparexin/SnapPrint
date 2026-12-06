import { describe, expect, it } from 'vitest';
import { DEFAULT_DOCUMENT_PRINT_RATES } from './print-pricing.js';
import { sanitizePrinterRates, validatePrinterPrintRatesKeys } from './printer-rate-sanitizer.js';

describe('sanitizePrinterRates & validatePrinterPrintRatesKeys (SSOT)', () => {
  it('strips color rates and normalizes duplex rates for monochrome simplex printers', () => {
    const sanitized = sanitizePrinterRates(DEFAULT_DOCUMENT_PRINT_RATES, false, false, 'bw_only');

    expect(sanitized.A4?.black_and_white).toEqual({
      singleSidedMinor: 200,
      doubleSidedMinor: 400,
    });
    expect(sanitized.A4?.color).toBeUndefined();
    for (const entry of Object.values(sanitized)) {
      expect(entry.color).toBeUndefined();
    }
  });

  it('respects bw_only, color_only, and both modes for color-capable duplex printers', () => {
    const bwOnly = sanitizePrinterRates(DEFAULT_DOCUMENT_PRINT_RATES, true, true, 'bw_only');
    expect(bwOnly.A4?.black_and_white).toEqual({ singleSidedMinor: 200, doubleSidedMinor: 300 });
    expect(bwOnly.A4?.color).toBeUndefined();

    const colorOnly = sanitizePrinterRates(DEFAULT_DOCUMENT_PRINT_RATES, true, true, 'color_only');
    expect(colorOnly.A4?.color).toEqual({ singleSidedMinor: 1000, doubleSidedMinor: 1800 });
    expect(colorOnly.A4?.black_and_white).toBeUndefined();

    const both = sanitizePrinterRates(DEFAULT_DOCUMENT_PRINT_RATES, true, true, 'both');
    expect(both.A4?.black_and_white).toBeDefined();
    expect(both.A4?.color).toBeDefined();
  });

  it('validates paper size keys and print mode keys cleanly', () => {
    expect(
      validatePrinterPrintRatesKeys({
        A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
        cps_poster_12x18: { color: { singleSidedMinor: 1500, doubleSidedMinor: 2800 } },
      })
    ).toBeNull();

    expect(
      validatePrinterPrintRatesKeys({
        bad_size: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
      })
    ).toContain('Unsupported paper size');

    expect(
      validatePrinterPrintRatesKeys({
        A4: { sepia: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
      })
    ).toBe('Print rate modes must be black_and_white or color.');
  });
});
