import {
  AdminPrinterConfigItem,
  AdminUpdatePrinterRequest,
  DuplexSupport,
  PaperSize,
  PrinterPrintMode,
  PrinterRole,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  normalizePrinterRole,
  resolveEffectivePrintMode,
  sanitizePrinterRates,
} from '@snapprint/domain';

export interface AdminPrinterCapsState {
  isEnabled: boolean;
  role: PrinterRole;
  isColor: boolean;
  printMode: PrinterPrintMode;
  duplexSupport: DuplexSupport;
}

export interface AdminPrinterSelectDef {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  opts: Array<{ v: string; l: string; disabled?: boolean }>;
}

export function buildInitialPrinterCaps(printer: AdminPrinterConfigItem): AdminPrinterCapsState {
  return {
    isEnabled: printer.isEnabled,
    role: normalizePrinterRole(printer.role),
    isColor: printer.isColorSupported,
    printMode: resolveEffectivePrintMode(printer),
    duplexSupport: printer.duplexSupport,
  };
}

export function buildInitialAdminRates(
  printer: AdminPrinterConfigItem,
  studioDefaultRates?: StudioPrintRatesContract
): StudioPrintRatesContract {
  return sanitizePrinterRates(
    printer.printRates || studioDefaultRates || DEFAULT_DOCUMENT_PRINT_RATES,
    Boolean(printer.isColorSupported),
    printer.duplexSupport === 'supported',
    printer.isColorSupported ? printer.printMode : 'bw_only'
  );
}

export function buildAdminUpdatePayload(
  caps: AdminPrinterCapsState,
  sizes: PaperSize[],
  duplexSizes: PaperSize[],
  rates: StudioPrintRatesContract
): AdminUpdatePrinterRequest {
  const effectivePrintMode = caps.isColor ? caps.printMode : 'bw_only';
  const isDuplex = caps.duplexSupport === 'supported';
  return {
    isEnabled: caps.isEnabled,
    role: caps.role,
    isColorSupported: caps.isColor,
    printMode: effectivePrintMode,
    duplexSupport: caps.duplexSupport,
    supportedPaperSizes: sizes,
    supportedDuplexSizes: isDuplex ? duplexSizes.filter((s) => sizes.includes(s)) : [],
    printRates: sanitizePrinterRates(rates, caps.isColor, isDuplex, effectivePrintMode),
  };
}

export function buildAdminPrinterSelects(
  printerId: string,
  caps: AdminPrinterCapsState,
  onChange: (patch: Partial<AdminPrinterCapsState>) => void
): AdminPrinterSelectDef[] {
  const effectiveMode: PrinterPrintMode = caps.isColor ? caps.printMode : 'bw_only';
  return [
    {
      id: `prn-status-${printerId}`,
      label: 'Printer Enabled',
      value: caps.isEnabled ? 'enabled' : 'disabled',
      onChange: (v: string) => onChange({ isEnabled: v === 'enabled' }),
      opts: [
        { v: 'enabled', l: 'Enabled (Active in Fleet)' },
        { v: 'disabled', l: 'Disabled (Hidden from Customers)' },
      ],
    },
    {
      id: `prn-role-${printerId}`,
      label: 'Printer Role',
      value: normalizePrinterRole(caps.role),
      onChange: (v: string) => onChange({ role: v as PrinterRole }),
      opts: [
        { v: 'primary', l: 'Primary' },
        { v: 'backup', l: 'Backup' },
      ],
    },
    {
      id: `prn-color-${printerId}`,
      label: 'Hardware Capability',
      value: caps.isColor ? 'color' : 'mono',
      onChange: (v: string) =>
        onChange({ isColor: v === 'color', printMode: v === 'color' ? caps.printMode : 'bw_only' }),
      opts: [
        { v: 'mono', l: 'Monochrome Hardware (B&W)' },
        { v: 'color', l: 'Color Hardware' },
      ],
    },
    {
      id: `prn-mode-${printerId}`,
      label: 'Print Type Permission',
      value: effectiveMode,
      onChange: (v: string) => onChange({ printMode: v as PrinterPrintMode }),
      opts: [
        { v: 'bw_only', l: 'B&W Only' },
        { v: 'color_only', l: 'Colour Only', disabled: !caps.isColor },
        { v: 'both', l: 'Both (B&W & Colour)', disabled: !caps.isColor },
      ],
    },
    {
      id: `prn-duplex-${printerId}`,
      label: 'Duplex Capability',
      value: caps.duplexSupport,
      onChange: (v: string) => onChange({ duplexSupport: v as DuplexSupport }),
      opts: [
        { v: 'unsupported', l: 'Single-Sided Only' },
        { v: 'supported', l: 'Duplex Supported (Two-Sided)' },
        { v: 'unknown', l: 'Unverified' },
      ],
    },
  ];
}

export function sameSortedSizes(a: readonly PaperSize[], b: readonly PaperSize[]): boolean {
  return [...a].sort().join(',') === [...b].sort().join(',');
}

export function isAdminCapsDirty(a: AdminPrinterCapsState, b: AdminPrinterCapsState): boolean {
  return (
    a.isEnabled !== b.isEnabled ||
    a.role !== b.role ||
    a.isColor !== b.isColor ||
    a.printMode !== b.printMode ||
    a.duplexSupport !== b.duplexSupport
  );
}
