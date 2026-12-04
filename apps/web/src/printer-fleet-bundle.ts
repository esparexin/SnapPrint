import { CustomPaperSize, StandardPaperSizeDefinition, Studio } from '@snapprint/contracts';
import {
  AgentDevice,
  clearFleetStatusCache,
  fetchStudioFleetStatus,
  StudioFleetAllowance,
  StudioPrinter,
} from './printer-client';
import { clearPaperSizesCache, fetchStudioPaperSizes } from './printer-capability-client.js';
import { publishStudioFleetSnapshot } from './studio-fleet-store.js';
import { clearStudioCache, fetchStudio } from './workspace-client.js';

export interface FleetSnapshot {
  printers: StudioPrinter[];
  devices: AgentDevice[];
  standardSizes: StandardPaperSizeDefinition[];
  customSizes: CustomPaperSize[];
  enabledSizes: string[];
  allowance: StudioFleetAllowance | null;
  studio: Studio | null;
  adminManagedConfig: boolean;
}

const fleetSnapshotCache = new Map<string, FleetSnapshot>();

export function getCachedFleetSnapshot(studioId: string): FleetSnapshot | undefined {
  return fleetSnapshotCache.get(studioId);
}

export async function loadFleetSnapshot(
  studioId: string,
  options: { forceFresh: boolean; initialStudio?: Studio | null; fallbackStudio?: Studio | null }
): Promise<FleetSnapshot> {
  if (options.forceFresh) {
    clearFleetStatusCache(false);
    clearPaperSizesCache(studioId);
    if (options.initialStudio === undefined) clearStudioCache(studioId);
  }

  const [fleetData, sData, studioData] = await Promise.all([
    fetchStudioFleetStatus(studioId),
    fetchStudioPaperSizes(studioId).catch(() => ({
      standard: [],
      custom: [],
      enabledSizes: [],
    })),
    options.initialStudio !== undefined
      ? Promise.resolve(null)
      : fetchStudio(studioId).catch(() => null),
  ]);

  const next: FleetSnapshot = {
    printers: fleetData.printers,
    devices: fleetData.devices,
    standardSizes: sData.standard || [],
    customSizes: sData.custom || [],
    enabledSizes: sData.enabledSizes || ['A4'],
    allowance: fleetData.allowance ?? null,
    studio: options.initialStudio ?? studioData?.studio ?? options.fallbackStudio ?? null,
    adminManagedConfig: Boolean(
      fleetData.adminManagedConfig || (sData as { adminManagedConfig?: boolean }).adminManagedConfig
    ),
  };
  fleetSnapshotCache.set(studioId, next);
  publishStudioFleetSnapshot(studioId, next);
  return next;
}
