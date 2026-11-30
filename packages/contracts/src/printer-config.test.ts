import { describe, expect, it } from 'vitest';
import { AssignedStudioPrinterSchema, UpdatePrinterConfigurationRequestSchema } from './printer.js';

describe('Printer Configuration Schemas', () => {
  it('parses valid printer-specific configuration request', () => {
    const valid = UpdatePrinterConfigurationRequestSchema.parse({
      supportedPaperSizes: ['A4', 'A3'],
      supportedDuplexSizes: ['A4'],
      printRates: {
        A4: {
          black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 },
          color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
        },
      },
    });

    expect(valid.supportedPaperSizes).toEqual(['A4', 'A3']);
    expect(valid.printRates?.A4?.black_and_white?.singleSidedMinor).toBe(200);
  });

  it('rejects empty supported paper sizes', () => {
    expect(() =>
      UpdatePrinterConfigurationRequestSchema.parse({
        supportedPaperSizes: [],
      })
    ).toThrow();
  });

  it('allows AssignedStudioPrinterSchema to have printer-specific printRates', () => {
    const now = new Date().toISOString();
    const printer = AssignedStudioPrinterSchema.parse({
      id: 'prn_hp_01',
      studioId: 'std_koramangala',
      name: 'HP LaserJet',
      driverName: 'HP LaserJet Driver',
      printRates: {
        A4: {
          black_and_white: { singleSidedMinor: 150, doubleSidedMinor: 250 },
          color: { singleSidedMinor: 800, doubleSidedMinor: 1500 },
        },
      },
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(printer.printRates?.A4?.black_and_white?.singleSidedMinor).toBe(150);
  });
});
