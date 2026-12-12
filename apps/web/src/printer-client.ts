import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';
import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests';
import { authenticatedRequestKey, browserRequests } from './request-store';
import type {
  AgentDevice,
  AgentPairingKeyResponse,
  ShopPrinterStatus,
  StudioFleetAllowance,
  StudioPrinter,
} from './printer-fleet-types.js';
export * from './printer-fleet-types.js';
export { getApiBaseUrl };

export const DEFAULT_SERVICE_VERSION = process.env.NEXT_PUBLIC_SERVICE_VERSION || '0.2.9';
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
  studioId: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  fallbackMessage: string,
  fetchImpl: typeof fetch,
  body?: unknown
): Promise<T> {
  const key = operatorRequestKey(studioId, 'fleet');
  const data = await requestApiJson<T, PrinterApiError>(path, {
    method,
    credentials: 'include',
    ...(body !== undefined ? { json: body } : {}),
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage,
  });
  browserRequests.invalidate(key);
  return data;
}

export async function generateAgentPairingKey(
  studioId: string,
  fetchImpl: typeof fetch = fetch
): Promise<AgentPairingKeyResponse> {
  return mutateStudioJson(
    studioId,
    'POST',
    `/studios/${encodeURIComponent(studioId)}/agent/pairing-keys`,
    'Failed to generate agent pairing key',
    fetchImpl,
    {}
  );
}

export async function fetchStudioPrinters(
  studioId: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<{
  printers: StudioPrinter[];
  allowance?: StudioFleetAllowance;
}> {
  return requestApiJson(`/studios/${encodeURIComponent(studioId)}/printers`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal,
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage: 'Failed to fetch studio printers',
  });
}

export async function deleteStudioPrinter(
  studioId: string,
  printerId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; printerId: string }> {
  return mutateStudioJson(
    studioId,
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}`,
    'Failed to remove printer',
    fetchImpl
  );
}

export async function fetchStudioDevices(
  studioId: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<{ devices: AgentDevice[] }> {
  return requestApiJson(`/studios/${encodeURIComponent(studioId)}/devices`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal,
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
    studioId,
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

export function clearFleetStatusCache(studioId?: string) {
  if (studioId) browserRequests.invalidate(operatorRequestKey(studioId, 'fleet'));
  else browserRequests.clear(authenticatedRequestKey('operator'));
}

export function resetFleetStatusCacheForTests() {
  browserRequests.clear(authenticatedRequestKey('operator'));
}

export function fetchStudioFleetStatus(studioId: string, fetchImpl: typeof fetch = fetch) {
  return browserRequests.read(
    operatorRequestKey(studioId, 'fleet'),
    (signal) => loadStudioFleetStatus(studioId, fetchImpl, signal),
    { staleMs: STUDIO_RECONCILE_MS }
  );
}

export async function loadStudioFleetStatus(
  studioId: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
) {
  const [{ printers, allowance }, { devices }] = await Promise.all([
    fetchStudioPrinters(studioId, fetchImpl, signal),
    fetchStudioDevices(studioId, fetchImpl, signal),
  ]);
  return {
    printers,
    devices,
    allowance: allowance ?? null,
    status: computePrinterStatus(printers, devices),
    isPcBound: devices.some((device) => device.status === 'active'),
  };
}
