import { Db } from 'mongodb';
import {
  PaperSize,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { resolveItemsWithMeta } from './photo-asset.repository.js';
import {
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
  listStudioPrintersWithLiveness,
} from './printer.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';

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
 * Calculates current studio printer fleet allowance and capacity.
 * Supports unlimited active production printers without arbitrary hardcoded limits.
 */
export async function getStudioFleetAllowance(
  db: Db,
  studioId: string
): Promise<StudioFleetAllowance> {
  const studio = await db.collection<StudioDocument>(STUDIOS_COLLECTION).findOne({ id: studioId });
  const maxActivePrinters = studio?.settings?.maxActivePrinters;

  const printers = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find({ studioId })
    .toArray();

  const registeredCount = printers.length;
  const activePrinters = printers.filter(
    (p) => p.role === 'active_bw' || p.role === 'active_color'
  );
  const activeCount = activePrinters.length;
  const remainingActiveCapacity =
    typeof maxActivePrinters === 'number'
      ? Math.max(0, maxActivePrinters - activeCount)
      : undefined;

  return {
    registeredCount,
    activeCount,
    maxActivePrinters,
    remainingActiveCapacity,
    activeBwPrinterId: printers.find((p) => p.role === 'active_bw')?.id,
    activeColorPrinterId: printers.find((p) => p.role === 'active_color')?.id,
    isLimitReached: typeof maxActivePrinters === 'number' ? remainingActiveCapacity === 0 : false,
  };
}

export function deriveCapabilitiesFromPrinters(
  activePrinters: readonly StudioPrinterDocument[]
): StudioPublicCapabilities {
  const supportsColor = activePrinters.some((p) => p.isColorSupported);
  const duplexPrinters = activePrinters.filter((p) => p.duplexSupport === 'supported');
  const supportsDuplex = duplexPrinters.length > 0;
  const supportedDuplexSizes = Array.from(
    new Set(
      duplexPrinters.flatMap((p) =>
        p.supportedDuplexSizes && p.supportedDuplexSizes.length > 0
          ? p.supportedDuplexSizes
          : p.supportedPaperSizes
      )
    )
  );
  const supportedPaperSizes = Array.from(
    new Set(activePrinters.flatMap((p) => p.supportedPaperSizes))
  );

  return {
    supportsColor,
    supportsDuplex,
    supportedDuplexSizes,
    supportedPaperSizes: supportedPaperSizes.length > 0 ? supportedPaperSizes : ['A4'],
    customPaperSizes: [],
  };
}

/**
 * Returns public capabilities for active, online studio printers.
 */
export async function getStudioPublicCapabilities(
  db: Db,
  studioId: string
): Promise<StudioPublicCapabilities> {
  const { capabilities } = await getStudioActivePrintersAndCapabilities(db, studioId);
  return capabilities;
}

/**
 * Fetches active online printers and their derived public capabilities in a single database read.
 */
export async function getStudioActivePrintersAndCapabilities(
  db: Db,
  studioId: string
): Promise<{ activePrinters: StudioPrinterDocument[]; capabilities: StudioPublicCapabilities }> {
  const [allPrinters, allCustomSizes] = await Promise.all([
    listStudioPrintersWithLiveness(db, studioId),
    listCustomPaperSizes(db, studioId),
  ]);
  const activePrinters = allPrinters.filter(
    (p) => (p.role === 'active_bw' || p.role === 'active_color') && p.status === 'online'
  );

  const baseCaps = deriveCapabilitiesFromPrinters(activePrinters);
  const customPaperSizes = allCustomSizes
    .filter(
      (c) =>
        c.isEnabled && (baseCaps.supportedPaperSizes.includes(c.id) || activePrinters.length === 0)
    )
    .map((c) => ({
      id: c.id,
      name: c.name,
      width: c.width,
      height: c.height,
      unit: c.unit,
    }));

  return {
    activePrinters,
    capabilities: {
      ...baseCaps,
      customPaperSizes,
    },
  };
}

/**
 * Validates that requested duplex print options are supported by an online active printer in the shop.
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
  const printers = allPrinters.filter(
    (p) => (p.role === 'active_bw' || p.role === 'active_color') && p.status === 'online'
  );

  for (const item of items) {
    if (item.sides === 'double_sided' || item.sides === 'double') {
      const match = printers.find((p) => {
        if (p.duplexSupport !== 'supported') return false;
        if (item.colorMode === 'color' && !p.isColorSupported) return false;
        if (p.supportedDuplexSizes && p.supportedDuplexSizes.length > 0) {
          return p.supportedDuplexSizes.includes(item.paperSize as PaperSize);
        }
        return p.supportedPaperSizes.includes(item.paperSize as PaperSize);
      });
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

export async function prepareOrderAdmission<
  T extends { assetId: string; paperSize: string; colorMode: string; sides?: string },
>(
  db: Db,
  studioId: string,
  sessionId: string,
  items: readonly T[],
  studioRates?: StudioPrintRatesContract
): Promise<{
  error?: { status: number; code: string; message: string };
  items?: Array<{ config: T; filename: string; documentPageCount: number }>;
  rates?: StudioPrintRatesContract;
}> {
  const duplexCheck = await validateOrderDuplexFeasibility(db, studioId, items);
  if (!duplexCheck.allowed) {
    return {
      error: {
        status: 422,
        code: 'NO_DUPLEX_SUPPORT',
        message: duplexCheck.reason || 'No duplex support.',
      },
    };
  }
  const [itemsWithMeta, printerData] = await Promise.all([
    resolveItemsWithMeta(db, studioId, sessionId, items),
    getStudioActivePrintersAndCapabilities(db, studioId),
  ]);
  if (!itemsWithMeta) {
    return { error: { status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
  }
  return {
    items: itemsWithMeta,
    rates: resolveEffectiveStorefrontRates(studioRates, printerData.activePrinters),
  };
}

export function resolveEffectiveStorefrontRates(
  studioRates?: StudioPrintRatesContract,
  activePrinters?: StudioPrinterDocument[]
): StudioPrintRatesContract {
  const effective: StudioPrintRatesContract = { ...(studioRates || {}) };
  if (!activePrinters || activePrinters.length === 0) return effective;

  for (const printer of activePrinters) {
    if (!printer.printRates) continue;
    for (const [size, modes] of Object.entries(printer.printRates)) {
      if (!modes) continue;
      effective[size] = {
        ...(effective[size] || {}),
        black_and_white: modes.black_and_white ?? effective[size]?.black_and_white,
        ...(printer.isColorSupported && modes.color ? { color: modes.color } : {}),
      };
    }
  }
  return effective;
}
