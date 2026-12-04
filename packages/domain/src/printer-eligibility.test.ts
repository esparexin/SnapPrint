import { describe, expect, it } from 'vitest';
import {
  deriveStudioCapabilitiesFromFleet,
  doesPrinterAcceptColorMode,
  EligiblePrinterLike,
  isPrinterEligible,
  normalizePrinterRole,
  resolveEffectivePrintMode,
  resolveEffectiveRatesFromFleet,
  resolvePaperSizeCapabilityFlags,
} from './index.js';
import { resolvePrinterForJob } from './printer-routing.js';

describe('Centralized Printer Eligibility & Multi-Printer Capability Matrix', () => {
  const monoPrimary: EligiblePrinterLike = {
    id: 'prn_bw_1',
    name: 'HP LaserJet',
    role: 'primary',
    isColorSupported: false,
    printMode: 'bw_only',
    supportedPaperSizes: ['A4'],
    status: 'online',
    isEnabled: true,
    printRates: {
      A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
    },
  };

  const colorOnlyPrimary: EligiblePrinterLike = {
    id: 'prn_color_1',
    name: 'Epson L3250',
    role: 'primary',
    isColorSupported: true,
    printMode: 'color_only',
    supportedPaperSizes: ['A3'],
    status: 'online',
    isEnabled: true,
    printRates: {
      A3: { color: { singleSidedMinor: 2500, doubleSidedMinor: 4500 } },
    },
  };

  it('normalizes legacy roles to primary and backup', () => {
    expect(normalizePrinterRole('active_bw')).toBe('primary');
    expect(normalizePrinterRole('active_color')).toBe('primary');
    expect(normalizePrinterRole('primary')).toBe('primary');
    expect(normalizePrinterRole('standby')).toBe('backup');
    expect(normalizePrinterRole('backup')).toBe('backup');
  });

  it('clamps monochrome hardware to bw_only regardless of printMode', () => {
    expect(resolveEffectivePrintMode({ isColorSupported: false, printMode: 'color_only' })).toBe(
      'bw_only'
    );
    expect(resolveEffectivePrintMode({ isColorSupported: false, printMode: 'both' })).toBe(
      'bw_only'
    );
    expect(resolveEffectivePrintMode({ isColorSupported: true })).toBe('both');
    expect(resolveEffectivePrintMode({ isColorSupported: true, printMode: 'bw_only' })).toBe(
      'bw_only'
    );
  });

  it('treats online and busy as eligible while excluding error, offline, and disabled', () => {
    expect(isPrinterEligible({ isEnabled: true, status: 'online' })).toBe(true);
    expect(isPrinterEligible({ isEnabled: true, status: 'busy' })).toBe(true);
    expect(isPrinterEligible({ isEnabled: true, status: 'error' })).toBe(false);
    expect(isPrinterEligible({ isEnabled: true, status: 'offline' })).toBe(false);
    expect(isPrinterEligible({ isEnabled: false, status: 'online' })).toBe(false);
    expect(isPrinterEligible({ isEnabled: true, isOsInstalled: false, status: 'online' })).toBe(
      false
    );
  });

  it('enforces color_only and bw_only restrictions in doesPrinterAcceptColorMode and routing', () => {
    expect(doesPrinterAcceptColorMode(colorOnlyPrimary, 'color')).toBe(true);
    expect(doesPrinterAcceptColorMode(colorOnlyPrimary, 'bw')).toBe(false);

    const bwRes = resolvePrinterForJob({
      colorMode: 'bw',
      paperSize: 'A3',
      printers: [colorOnlyPrimary],
    });
    expect(bwRes.allowed).toBe(false);
    expect(bwRes.reason).toBe('NO_BW_SUPPORT');

    const colorOnBwPrinter: EligiblePrinterLike = {
      ...colorOnlyPrimary,
      printMode: 'bw_only',
    };
    const colorRes = resolvePrinterForJob({
      colorMode: 'color',
      paperSize: 'A3',
      printers: [colorOnBwPrinter],
    });
    expect(colorRes.allowed).toBe(false);
    expect(colorRes.reason).toBe('NO_COLOR_SUPPORT');
  });

  it('prefers online primary -> busy primary -> online backup -> busy backup', () => {
    const busyPrimary: EligiblePrinterLike = { ...monoPrimary, id: 'p_busy', status: 'busy' };
    const onlineBackup: EligiblePrinterLike = { ...monoPrimary, id: 'b_on', role: 'backup' };

    // Busy primary beats online backup (primary tier takes priority over backup tier)
    const res1 = resolvePrinterForJob({
      colorMode: 'bw',
      paperSize: 'A4',
      printers: [onlineBackup, busyPrimary],
    });
    expect(res1.selectedPrinter?.id).toBe('p_busy');

    // Online primary beats busy primary
    const res2 = resolvePrinterForJob({
      colorMode: 'bw',
      paperSize: 'A4',
      printers: [busyPrimary, monoPrimary],
    });
    expect(res2.selectedPrinter?.id).toBe('prn_bw_1');

    // Error/offline primary falls back to backup
    const errPrimary: EligiblePrinterLike = { ...monoPrimary, id: 'p_err', status: 'error' };
    const res3 = resolvePrinterForJob({
      colorMode: 'bw',
      paperSize: 'A4',
      printers: [errPrimary, onlineBackup],
    });
    expect(res3.allowed).toBe(true);
    expect(res3.selectedPrinter?.id).toBe('b_on');
  });

  it('derives accurate per-size capabilities and matching rates across multiple printers', () => {
    const { capabilities } = deriveStudioCapabilitiesFromFleet([monoPrimary, colorOnlyPrimary]);
    expect(capabilities.supportsBlackAndWhite).toBe(true);
    expect(capabilities.supportsColor).toBe(true);
    expect(capabilities.supportedPaperSizes).toEqual(['A4', 'A3']);
    expect(capabilities.paperSizeCapabilities?.A4).toEqual({
      supportsBw: true,
      supportsColor: false,
      supportsDuplex: false,
      supportsBwDuplex: false,
      supportsColorDuplex: false,
    });
    expect(capabilities.paperSizeCapabilities?.A3).toEqual({
      supportsBw: false,
      supportsColor: true,
      supportsDuplex: false,
      supportsBwDuplex: false,
      supportsColorDuplex: false,
    });

    const rates = resolveEffectiveRatesFromFleet(undefined, [monoPrimary, colorOnlyPrimary]);
    expect(rates.A4?.black_and_white?.singleSidedMinor).toBe(200);
    expect(rates.A4?.color).toBeUndefined();
    expect(rates.A3?.color?.singleSidedMinor).toBe(2500);
    expect(rates.A3?.black_and_white).toBeUndefined();
  });

  it('tracks per-color-mode duplex support accurately on shared paper sizes', () => {
    const bwDuplex: EligiblePrinterLike = {
      ...monoPrimary,
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
    };
    const colorSimplex: EligiblePrinterLike = {
      ...colorOnlyPrimary,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
    };
    const { capabilities } = deriveStudioCapabilitiesFromFleet([bwDuplex, colorSimplex]);
    expect(capabilities.paperSizeCapabilities?.A4).toEqual({
      supportsBw: true,
      supportsColor: true,
      supportsDuplex: true,
      supportsBwDuplex: true,
      supportsColorDuplex: false,
    });
    expect(resolvePaperSizeCapabilityFlags('A4', capabilities)).toEqual({
      isBwSupported: true,
      isColorSupported: true,
      isBwDuplexSupported: true,
      isColorDuplexSupported: false,
    });
  });
});
