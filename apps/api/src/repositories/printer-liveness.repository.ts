import { Db } from 'mongodb';
import {
  CapabilityProvenance,
  DiscoveredPrinter,
  DuplexSupport,
  PaperSize,
  PrinterAssignmentType,
  PrinterHardwareTelemetry,
  PrintableMarginsMm,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  normalizePrinterRole,
  normalizeStudioPrintRates,
  resolveEffectivePrintMode,
} from '@snapprint/domain';
import {
  AGENT_DEVICES_COLLECTION,
  AgentDeviceDocument,
  AGENT_HEARTBEAT_TIMEOUT_MS,
} from './agent-device.repository.js';

export const PRINTERS_COLLECTION = 'studio_printers';

export interface StudioPrinterDocument {
  id: string;
  studioId: string;
  name: string;
  driverName: string;
  manufacturer?: string;
  model?: string;
  portName?: string;
  role: PrinterRole;
  printMode?: PrinterPrintMode;
  isColorSupported: boolean;
  supportedPaperSizes: PaperSize[];
  duplexSupport: DuplexSupport;
  supportedDuplexSizes: PaperSize[];
  capabilityProvenance: CapabilityProvenance;
  status: PrinterStatus;
  isDefaultOsPrinter: boolean;
  isOsInstalled?: boolean;
  isEnabled?: boolean;
  assignmentType?: PrinterAssignmentType;
  telemetry?: PrinterHardwareTelemetry;
  printableMarginsMm?: PrintableMarginsMm;
  printRates?: StudioPrintRatesContract;
  deviceId?: string;
  deviceHostname?: string;
  agentVersion?: string;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizePrinterDocument(p: StudioPrinterDocument): StudioPrinterDocument {
  return {
    ...p,
    role: normalizePrinterRole(p.role),
    printMode: resolveEffectivePrintMode(p),
    isEnabled: p.isEnabled !== false,
    ...(p.printRates !== undefined ? { printRates: normalizeStudioPrintRates(p.printRates) } : {}),
  };
}

export async function listStudioPrinters(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const docs = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find({ studioId }, { projection: { _id: 0 } })
    .toArray();
  return docs.map(normalizePrinterDocument);
}

export interface StudioPrintersAndLiveness {
  printers: StudioPrinterDocument[];
  hasOnlineAgent: boolean;
}

export async function listStudioPrintersAndAgentLiveness(
  db: Db,
  studioId: string
): Promise<StudioPrintersAndLiveness> {
  const cutoff = new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS);
  const [rawPrinters, allStudioDevices] = await Promise.all([
    db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .find({ studioId }, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<AgentDeviceDocument>(AGENT_DEVICES_COLLECTION)
      .find(
        { studioId },
        {
          projection: {
            _id: 0,
            deviceId: 1,
            status: 1,
            lastHeartbeatAt: 1,
            hostname: 1,
            workstationLabel: 1,
            agentVersion: 1,
          },
        }
      )
      .toArray(),
  ]);

  const printers = rawPrinters.map(normalizePrinterDocument);
  if (allStudioDevices.length === 0) {
    return { printers, hasOnlineAgent: false };
  }

  const hostByDeviceId = new Map<string, string>();
  const versionByDeviceId = new Map<string, string>();
  const onlineDeviceIds = new Set<string>();
  const onlineVersions: string[] = [];
  for (const d of allStudioDevices) {
    const label = d.workstationLabel || d.hostname;
    if (d.deviceId && label) hostByDeviceId.set(d.deviceId, label);
    if (d.deviceId && d.agentVersion) versionByDeviceId.set(d.deviceId, d.agentVersion);
    if (d.status === 'active' && d.lastHeartbeatAt && new Date(d.lastHeartbeatAt) >= cutoff) {
      onlineDeviceIds.add(d.deviceId);
      if (d.agentVersion) onlineVersions.push(d.agentVersion);
    }
  }
  const hasOnlineAgent = onlineDeviceIds.size > 0;
  const fallbackOnlineVersion = onlineVersions.length === 1 ? onlineVersions[0] : undefined;

  return {
    hasOnlineAgent,
    printers: printers.map((p) => {
      const isDeviceOnline = p.deviceId ? onlineDeviceIds.has(p.deviceId) : hasOnlineAgent;
      const resolvedVersion =
        (p.deviceId ? versionByDeviceId.get(p.deviceId) : undefined) ?? fallbackOnlineVersion;
      return {
        ...p,
        ...(p.deviceId && hostByDeviceId.has(p.deviceId)
          ? { deviceHostname: hostByDeviceId.get(p.deviceId) }
          : {}),
        ...(resolvedVersion ? { agentVersion: resolvedVersion } : {}),
        // Preserve online, busy, error, or offline when agent device heartbeat is active.
        status: isDeviceOnline ? p.status : 'offline',
      };
    }),
  };
}

export async function listStudioPrintersWithLiveness(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const { printers } = await listStudioPrintersAndAgentLiveness(db, studioId);
  return printers;
}

export function buildSyncedPrinterFields(
  p: DiscoveredPrinter,
  existing: StudioPrinterDocument | null,
  deviceId: string | undefined,
  now: Date
): Partial<StudioPrinterDocument> {
  const isManualVerified = existing?.capabilityProvenance === 'manual_verified';
  // Operator-saved paper sizes are preserved across syncs/re-registration over limited OS driver lists;
  // if hardware with fewer supported sizes replaces a printer under the exact same printerId, the operator
  // must remove or reconfigure the printer.
  const isPaperSizesPreserved = Boolean(existing?.supportedPaperSizes?.length);
  const existingCustomSizes =
    existing?.supportedPaperSizes?.filter((s) => typeof s === 'string' && s.startsWith('cps_')) ??
    [];
  const mergedSupportedPaperSizes =
    isPaperSizesPreserved && existing?.supportedPaperSizes?.length
      ? existing.supportedPaperSizes
      : Array.from(new Set([...p.supportedPaperSizes, ...existingCustomSizes]));

  const effectiveColorSupport = isManualVerified ? existing!.isColorSupported : p.isColorSupported;
  const effectiveDuplexSupport = isManualVerified
    ? existing!.duplexSupport
    : (p.duplexSupport ?? 'unknown');
  const preservedPrintMode = existing
    ? resolveEffectivePrintMode({
        isColorSupported: effectiveColorSupport,
        printMode: existing.printMode,
      })
    : effectiveColorSupport
      ? 'both'
      : 'bw_only';

  return {
    name: p.name,
    driverName: p.driverName,
    ...(p.manufacturer ? { manufacturer: p.manufacturer } : {}),
    ...(p.model ? { model: p.model } : {}),
    ...(p.portName ? { portName: p.portName } : {}),
    isColorSupported: effectiveColorSupport,
    printMode: preservedPrintMode,
    supportedPaperSizes: mergedSupportedPaperSizes,
    duplexSupport: effectiveDuplexSupport,
    supportedDuplexSizes: isManualVerified
      ? existing!.supportedDuplexSizes
      : isPaperSizesPreserved &&
          effectiveDuplexSupport === 'supported' &&
          existing?.supportedDuplexSizes !== undefined
        ? existing.supportedDuplexSizes
        : (p.supportedDuplexSizes ?? []),
    capabilityProvenance: isManualVerified
      ? 'manual_verified'
      : (p.capabilityProvenance ?? 'unverified'),
    status: p.status,
    isDefaultOsPrinter: p.isDefaultOsPrinter,
    isOsInstalled: p.isOsInstalled ?? true,
    isEnabled: existing?.isEnabled ?? true,
    telemetry: p.telemetry,
    ...(p.printableMarginsMm ? { printableMarginsMm: p.printableMarginsMm } : {}),
    deviceId: p.deviceId || deviceId || existing?.deviceId,
    lastSeenAt: now,
    updatedAt: now,
  };
}

export function toOperatorPrinterResponse(updated: StudioPrinterDocument) {
  return {
    id: updated.id,
    studioId: updated.studioId,
    name: updated.name,
    driverName: updated.driverName,
    role: updated.role,
    printMode: updated.printMode,
    isColorSupported: updated.isColorSupported,
    supportedPaperSizes: updated.supportedPaperSizes,
    duplexSupport: updated.duplexSupport || 'unknown',
    supportedDuplexSizes: updated.supportedDuplexSizes || [],
    capabilityProvenance: updated.capabilityProvenance || 'unverified',
    status: updated.status,
    isDefaultOsPrinter: updated.isDefaultOsPrinter,
    isEnabled: updated.isEnabled !== false,
    deviceId: updated.deviceId,
    lastSeenAt: updated.lastSeenAt.toISOString(),
    printRates: updated.printRates,
  };
}
