import { Db } from 'mongodb';
import { CustomPaperSize, PaperSize, StudioPublicCapabilities } from '@snapprint/contracts';
import {
  deriveStudioCapabilitiesFromFleet,
  doesPrinterAcceptColorMode,
  doesPrinterSupportDuplexForSize,
  isPrinterEligible,
  normalizePrinterRole,
  resolveEffectivePrintMode,
} from '@snapprint/domain';
import {
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
  listStudioPrintersWithLiveness,
  normalizePrinterDocument,
} from './printer.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
export {
  prepareOrderAdmission,
  resolveEffectiveStorefrontRates,
} from './printer-pricing-admission.repository.js';

export interface StudioFleetAllowance {
  registeredCount: number;
  activeCount: number;
  maxActivePrinters?: number;
  remainingActiveCapacity?: number;
  activeBwPrinterId?: string;
  activeColorPrinterId?: string;
  isLimitReached: boolean;
}

/**
 * Pure calculation of studio printer fleet allowance from already-loaded printers.
 */
export function computeStudioFleetAllowance(
  printers: readonly StudioPrinterDocument[],
  maxActivePrinters?: number
): StudioFleetAllowance {
  const registeredCount = printers.length;
  const enabledPrimaries = printers.filter(
    (p) => p.isEnabled !== false && normalizePrinterRole(p.role) === 'primary'
  );
  const activeCount = enabledPrimaries.length;
  const remainingActiveCapacity =
    typeof maxActivePrinters === 'number'
      ? Math.max(0, maxActivePrinters - activeCount)
      : undefined;

  return {
    registeredCount,
    activeCount,
    maxActivePrinters,
    remainingActiveCapacity,
    activeBwPrinterId: enabledPrimaries.find((p) => {
      const m = resolveEffectivePrintMode(p);
      return m === 'bw_only' || m === 'both';
    })?.id,
    activeColorPrinterId: enabledPrimaries.find((p) => {
      const m = resolveEffectivePrintMode(p);
      return p.isColorSupported && (m === 'color_only' || m === 'both');
    })?.id,
    isLimitReached: typeof maxActivePrinters === 'number' ? remainingActiveCapacity === 0 : false,
  };
}

/**
 * Calculates current studio printer fleet allowance and capacity.
 * Supports unlimited active production printers without arbitrary hardcoded limits.
 */
export async function getStudioFleetAllowance(
  db: Db,
  studioId: string
): Promise<StudioFleetAllowance> {
  const [studio, printers] = await Promise.all([
    db
      .collection<StudioDocument>(STUDIOS_COLLECTION)
      .findOne({ id: studioId }, { projection: { _id: 0, 'settings.maxActivePrinters': 1 } }),
    db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .find(
        { studioId },
        { projection: { _id: 0, id: 1, role: 1, isEnabled: 1, isColorSupported: 1, printMode: 1 } }
      )
      .toArray(),
  ]);

  return computeStudioFleetAllowance(
    printers.map(normalizePrinterDocument),
    studio?.settings?.maxActivePrinters
  );
}

export async function hasActivePrinterAssigned(db: Db, studioId: string): Promise<boolean> {
  const printers = await listStudioPrintersWithLiveness(db, studioId);
  return printers.some(isPrinterEligible);
}

export function deriveCapabilitiesFromPrinters(
  activePrinters: readonly StudioPrinterDocument[]
): StudioPublicCapabilities {
  return deriveStudioCapabilitiesFromFleet(activePrinters, []).capabilities;
}

/**
 * Returns public capabilities for eligible (enabled, online/busy) studio printers.
 */
export async function getStudioPublicCapabilities(
  db: Db,
  studioId: string
): Promise<StudioPublicCapabilities> {
  const { capabilities } = await getStudioActivePrintersAndCapabilities(db, studioId);
  return capabilities;
}

/**
 * Fetches eligible (enabled, online/busy) printers and their derived public capabilities.
 */
export async function getStudioActivePrintersAndCapabilities(
  db: Db,
  studioId: string
): Promise<{
  activePrinters: StudioPrinterDocument[];
  capabilities: StudioPublicCapabilities;
  customSizes: CustomPaperSize[];
}> {
  const [allPrinters, allCustomSizes] = await Promise.all([
    listStudioPrintersWithLiveness(db, studioId),
    listCustomPaperSizes(db, studioId),
  ]);
  const { eligiblePrinters, capabilities } = deriveStudioCapabilitiesFromFleet(
    allPrinters,
    allCustomSizes
  );
  const eligibleIds = new Set(eligiblePrinters.map((e) => e.id));
  return {
    activePrinters: allPrinters.filter((p) => eligibleIds.has(p.id)),
    capabilities,
    customSizes: allCustomSizes,
  };
}

/**
 * Validates that requested duplex print options are supported by an eligible printer in the shop.
 * Fail-closed: returns allowed: false if any requested duplex item cannot be fulfilled.
 */
export async function validateOrderDuplexFeasibility(
  db: Db,
  studioId: string,
  items: readonly { paperSize: string; colorMode: string; sides?: string }[]
): Promise<{ allowed: boolean; reason?: string }> {
  const hasDuplex = items.some((i) => i.sides === 'double_sided' || i.sides === 'double');
  if (!hasDuplex) return { allowed: true };

  const allPrinters = await listStudioPrintersWithLiveness(db, studioId);
  const printers = allPrinters.filter(isPrinterEligible);

  for (const item of items) {
    if (item.sides === 'double_sided' || item.sides === 'double') {
      const mode = item.colorMode === 'color' ? 'color' : 'bw';
      const match = printers.find(
        (p) =>
          p.supportedPaperSizes.includes(item.paperSize as PaperSize) &&
          doesPrinterAcceptColorMode(p, mode) &&
          doesPrinterSupportDuplexForSize(p, item.paperSize as PaperSize)
      );
      if (!match) {
        return {
          allowed: false,
          reason: `Double-sided (duplex) printing is not supported for ${item.paperSize} (${item.colorMode}).`,
        };
      }
    }
  }
  return { allowed: true };
}
