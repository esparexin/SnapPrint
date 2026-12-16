import { describe, expect, it } from 'vitest';
import { DEFAULT_DOCUMENT_PRINT_RATES } from './print-pricing.js';
import { parseRupeesToMinorUnits } from './payment-calculator.js';
import {
  mergeAndValidatePrintRatesPatch,
  normalizeStudioPrintRates,
  sanitizePrinterRates,
  updateStudioRateField,
  validatePrinterPrintRatesKeys,
} from './printer-rate-sanitizer.js';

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

  it('preserves optional first print prices including 0 and drops duplex first print on simplex printers', () => {
    const withFirst = {
      A4: {
        black_and_white: {
          singleSidedMinor: 0,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 0,
          firstPrintDoubleSidedMinor: 800,
        },
      },
    };
    const duplexOut = sanitizePrinterRates(withFirst, false, true, 'bw_only');
    expect(duplexOut.A4?.black_and_white).toEqual({
      singleSidedMinor: 0,
      doubleSidedMinor: 400,
      firstPrintSingleSidedMinor: 0,
      firstPrintDoubleSidedMinor: 800,
    });

    const simplexOut = sanitizePrinterRates(withFirst, false, false, 'bw_only');
    expect(simplexOut.A4?.black_and_white).toEqual({
      singleSidedMinor: 0,
      doubleSidedMinor: 0,
      firstPrintSingleSidedMinor: 0,
    });
  });

  it('normalizes legacy null values to undefined while preserving zero values', () => {
    const normalized = normalizeStudioPrintRates({
      A4: {
        black_and_white: {
          singleSidedMinor: 0,
          doubleSidedMinor: 300,
          firstPrintSingleSidedMinor: null,
          firstPrintDoubleSidedMinor: 500,
        },
      },
    });
    expect(normalized?.A4?.black_and_white).toEqual({
      singleSidedMinor: 0,
      doubleSidedMinor: 300,
      firstPrintDoubleSidedMinor: 500,
    });
    expect('firstPrintSingleSidedMinor' in (normalized?.A4?.black_and_white ?? {})).toBe(false);
  });

  it('merges omitted first print prices safely, clears explicitly, and rejects floor violations', () => {
    const existingRates = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 500,
          firstPrintDoubleSidedMinor: 800,
        },
      },
    };

    // Omitted optional field in incoming patch preserves existing configured value
    const preserved = mergeAndValidatePrintRatesPatch({
      existingRates,
      incomingRates: {
        A4: { black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 } },
      },
    });
    expect(preserved.ok).toBe(true);
    if (preserved.ok) {
      expect(preserved.rates?.A4?.black_and_white?.firstPrintSingleSidedMinor).toBe(500);
      expect(preserved.rates?.A4?.black_and_white?.firstPrintDoubleSidedMinor).toBe(800);
    }

    // Explicit clear removes the configured optional price
    const cleared = mergeAndValidatePrintRatesPatch({
      existingRates,
      incomingRates: {
        A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 400 } },
      },
      clearFirstPrintPrices: [
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'single_sided' },
      ],
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.rates?.A4?.black_and_white?.firstPrintSingleSidedMinor).toBeUndefined();
      expect(cleared.rates?.A4?.black_and_white?.firstPrintDoubleSidedMinor).toBe(800);
    }

    // Raising regular price above preserved first print price fails validation
    const invalid = mergeAndValidatePrintRatesPatch({
      existingRates,
      incomingRates: {
        A4: { black_and_white: { singleSidedMinor: 600, doubleSidedMinor: 400 } },
      },
    });
    expect(invalid.ok).toBe(false);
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

  it('parses decimal rupee rates to exact integer paise without floating-point drift', () => {
    expect(parseRupeesToMinorUnits('2.50')).toEqual({ ok: true, minor: 250, normalized: '2.50' });
    expect(parseRupeesToMinorUnits('1.20')).toEqual({ ok: true, minor: 120, normalized: '1.20' });
    expect(parseRupeesToMinorUnits('0.50')).toEqual({ ok: true, minor: 50, normalized: '0.50' });
    expect(parseRupeesToMinorUnits('02.50')).toEqual({ ok: true, minor: 250, normalized: '2.50' });
    expect(parseRupeesToMinorUnits('10')).toEqual({ ok: true, minor: 1000, normalized: '10' });
    expect(parseRupeesToMinorUnits('0')).toEqual({ ok: true, minor: 0, normalized: '0' });
    expect(parseRupeesToMinorUnits(19.99)).toEqual({ ok: true, minor: 1999, normalized: '19.99' });
    expect(parseRupeesToMinorUnits('-1')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseRupeesToMinorUnits('2.555')).toEqual({ ok: false, reason: 'too_many_decimals' });
    expect(parseRupeesToMinorUnits('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseRupeesToMinorUnits('abc')).toEqual({ ok: false, reason: 'invalid' });

    const updated = updateStudioRateField({
      printRates: {},
      paperSize: 'A4',
      mode: 'black_and_white',
      field: 'singleSidedMinor',
      rupees: 2.5,
      supportsBw: true,
      supportsColor: false,
    });
    expect(updated.A4?.black_and_white?.singleSidedMinor).toBe(250);
    expect(updated.A4?.color).toBeUndefined();
  });
});
