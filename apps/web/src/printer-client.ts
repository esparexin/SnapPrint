import { PrinterRole } from '@snapprint/contracts';
import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';
import type {
  AgentDevice,
  AgentPairingKeyResponse,
  ShopPrinterStatus,
  StudioFleetAllowance,
  StudioPrinter,
} from './printer-fleet-types.js';
export * from './printer-fleet-types.js';
export { getApiBaseUrl };

export const DEFAULT_SERVICE_VERSION = process.env.NEXT_PUBLIC_SERVICE_VERSION || '0.2.4';
export const DEFAULT_SERVICE_BINARY_NAME = `SnapPrintService-v${DEFAULT_SERVICE_VERSION}.exe`;

export function getServiceDownloadUrl(): string {
  return `${getApiBaseUrl()}/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`;
}

export class PrinterApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string, errors?: string[]) {
    super(message, statusCode, code, errors);
    this.name = 'PrinterApiError';
  }
}

export const createPrinterError: ErrorFactory<PrinterApiError> = (
  message,
  statusCode,
  code,
  errors
) => new PrinterApiError(message, statusCode, code, errors);

async function mutateStudioJson<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  fallbackMessage: string,
  fetchImpl: typeof fetch,
  body?: unknown
): Promise<T> {
  const data = await requestApiJson<T, PrinterApiError>(path, {
    method,
    credentials: 'include',
    ...(body !== undefined ? { json: body } : {}),
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage,
  });
  clearFleetStatusCache();
  return data;
}

export async function generateAgentPairingKey(
  studioId: string,
  fetchImpl: typeof fetch = fetch
): Promise<AgentPairingKeyResponse> {
  return mutateStudioJson(
    'POST',
    `/studios/${encodeURIComponent(studioId)}/agent/pairing-keys`,
    'Failed to generate agent pairing key',
    fetchImpl,
    {}
  );
}

export async function fetchStudioPrinters(
  studioId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{
  printers: StudioPrinter[];
  allowance?: StudioFleetAllowance;
  adminManagedConfig?: boolean;
}> {
  return requestApiJson(`/studios/${encodeURIComponent(studioId)}/printers`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage: 'Failed to fetch studio printers',
  });
}

export async function updatePrinterRole(
  studioId: string,
  printerId: string,
  role: PrinterRole,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; printerId: string; role: PrinterRole }> {
  return mutateStudioJson(
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/role`,
    'Failed to update printer role',
    fetchImpl,
    { role }
  );
}

export async function deleteStudioPrinter(
  studioId: string,
  printerId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; printerId: string }> {
  return mutateStudioJson(
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}`,
    'Failed to remove printer',
    fetchImpl
  );
}

export async function fetchStudioDevices(
  studioId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ devices: AgentDevice[] }> {
  return requestApiJson(`/studios/${encodeURIComponent(studioId)}/devices`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage: 'Failed to fetch studio devices',
  });
}

export async function revokeAgentDevice(
  studioId: string,
  deviceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; deviceId: string; status: string }> {
  return mutateStudioJson(
    'POST',
    `/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}/revoke`,
    'Failed to revoke device',
    fetchImpl,
    {}
  );
}

export function computePrinterStatus(
  printers: readonly { status: string; deviceId?: string; isEnabled?: boolean }[],
  devices: readonly { deviceId?: string; isOnline: boolean }[]
): ShopPrinterStatus {
  if (!printers || printers.length === 0) return 'not_added';
  const onlineDeviceIds = new Set(
    devices.filter((d) => d.isOnline && d.deviceId).map((d) => d.deviceId)
  );
  const hasLivePrinter = printers.some((p) => {
    if (p.isEnabled === false) return false;
    if (p.status !== 'online' && p.status !== 'busy') return false;
    if (p.deviceId) return onlineDeviceIds.has(p.deviceId);
    return devices.some((d) => d.isOnline);
  });
  return hasLivePrinter ? 'connected' : 'offline';
}

let cachedFleetPromise: {
  studioId: string;
  timestamp: number;
  promise: Promise<{
    printers: StudioPrinter[];
    devices: AgentDevice[];
    allowance?: StudioFleetAllowance | null;
    adminManagedConfig?: boolean;
  }>;
} | null = null;

const fleetCacheInvalidationListeners = new Set<() => void>();

export function subscribeFleetCacheInvalidation(listener: () => void): () => void {
  fleetCacheInvalidationListeners.add(listener);
  return () => {
    fleetCacheInvalidationListeners.delete(listener);
  };
}

export function clearFleetStatusCache(notifyListeners = true): void {
  cachedFleetPromise = null;
  if (notifyListeners) {
    for (const listener of fleetCacheInvalidationListeners) {
      listener();
    }
  }
}
export function resetFleetStatusCacheForTests(): void {
  clearFleetStatusCache(false);
}

export async function fetchStudioFleetStatus(
  studioId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{
  printers: StudioPrinter[];
  devices: AgentDevice[];
  allowance?: StudioFleetAllowance | null;
  adminManagedConfig?: boolean;
  status: ShopPrinterStatus;
}> {
  const now = Date.now();
  if (
    !cachedFleetPromise ||
    cachedFleetPromise.studioId !== studioId ||
    now - cachedFleetPromise.timestamp > 10_000
  ) {
    const promise = Promise.all([
      fetchStudioPrinters(studioId, fetchImpl),
      fetchStudioDevices(studioId, fetchImpl),
    ])
      .then(([pRes, dRes]) => ({
        printers: pRes.printers,
        devices: dRes.devices,
        allowance: pRes.allowance ?? null,
        adminManagedConfig: Boolean(pRes.adminManagedConfig),
      }))
      .catch((err) => {
        if (cachedFleetPromise?.promise === promise) cachedFleetPromise = null;
        throw err;
      });
    cachedFleetPromise = { studioId, timestamp: now, promise };
  }
  const { printers, devices, allowance, adminManagedConfig } = await cachedFleetPromise.promise;
  return {
    printers,
    devices,
    allowance,
    adminManagedConfig,
    status: computePrinterStatus(printers, devices),
  };
}
