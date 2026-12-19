import { DiscoveredPrinter } from '@snapprint/contracts';
import { StudioPrinterDocument } from './printer-liveness.repository.js';

export function optionalNonEmptyText(value: string | null | undefined): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export const MISSING_OS_PRINTER_TELEMETRY = {
  hardwareAlert: 'spooler_stopped' as const,
  displayMessage: 'Printer removed or unavailable in operating system',
  pendingQueueCount: 0,
  isUsbConnected: false,
};

export function selectEligibleDiscoveredPrinters(printers: DiscoveredPrinter[]) {
  const allowVirtual = ['1', 'true'].includes(process.env.SNAPPRINT_ALLOW_VIRTUAL_PRINTERS ?? '');
  const spamRegex = /anydesk|onenote|xps document|fax|cutepdf|adobe pdf|virtual print/i;
  const pdfRegex = /print to pdf/i;
  const nonSpamPrinters = printers.filter(
    (p) => !spamRegex.test(`${p.name} ${p.driverName || ''}`)
  );
  const physicalOnly = nonSpamPrinters.filter(
    (p) => !pdfRegex.test(`${p.name} ${p.driverName || ''}`)
  );
  const eligiblePrinters =
    physicalOnly.length > 0 && !allowVirtual ? physicalOnly : nonSpamPrinters;
  const deleteRegex =
    physicalOnly.length > 0 && !allowVirtual
      ? /anydesk|print to pdf|onenote|xps document|fax|cutepdf|adobe pdf|virtual print/i
      : spamRegex;
  return { eligiblePrinters, deleteRegex };
}

export function samePrinterTelemetry(
  a?: StudioPrinterDocument['telemetry'],
  b?: StudioPrinterDocument['telemetry']
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.hardwareAlert === b.hardwareAlert &&
    a.displayMessage === b.displayMessage &&
    a.pendingQueueCount === b.pendingQueueCount &&
    a.isUsbConnected === b.isUsbConnected
  );
}

function sameStringList(a?: readonly string[], b?: readonly string[]): boolean {
  const left = a ?? [];
  const right = b ?? [];
  return left.length === right.length && left.every((val, idx) => val === right[idx]);
}

export function hasMeaningfulPrinterChange(
  before: StudioPrinterDocument | null,
  after: StudioPrinterDocument
): boolean {
  if (!before) return true;
  return (
    before.name !== after.name ||
    before.driverName !== after.driverName ||
    before.portName !== after.portName ||
    before.role !== after.role ||
    before.printMode !== after.printMode ||
    before.isColorSupported !== after.isColorSupported ||
    before.duplexSupport !== after.duplexSupport ||
    before.capabilityProvenance !== after.capabilityProvenance ||
    before.status !== after.status ||
    before.isDefaultOsPrinter !== after.isDefaultOsPrinter ||
    (before.isOsInstalled !== false) !== (after.isOsInstalled !== false) ||
    (before.isEnabled !== false) !== (after.isEnabled !== false) ||
    before.deviceId !== after.deviceId ||
    !sameStringList(before.supportedPaperSizes, after.supportedPaperSizes) ||
    !sameStringList(before.supportedDuplexSizes, after.supportedDuplexSizes) ||
    !samePrinterTelemetry(before.telemetry, after.telemetry)
  );
}
