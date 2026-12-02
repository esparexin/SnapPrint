import {
  AdminPrinterConfigItem,
  DuplexSupport,
  PrinterPrintMode,
  PrinterRole,
} from '@snapprint/contracts';
import { normalizePrinterRole, resolveEffectivePrintMode } from '@snapprint/domain';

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
