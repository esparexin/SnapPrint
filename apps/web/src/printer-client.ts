import { PrinterRole } from '@snapprint/contracts';
import { getApiBaseUrl } from './auth-client.js';
import type {
  AgentDevice,
  AgentPairingKeyResponse,
  ShopPrinterStatus,
  StudioFleetAllowance,
  StudioPrinter,
} from './printer-fleet-types.js';
export * from './printer-fleet-types.js';
export { getApiBaseUrl };

export const DEFAULT_SERVICE_VERSION = process.env.NEXT_PUBLIC_SERVICE_VERSION || '0.2.1';
export const DEFAULT_SERVICE_BINARY_NAME = `SnapPrintService-v${DEFAULT_SERVICE_VERSION}.exe`;
export const DEFAULT_AGENT_INSTALLER_NAME = DEFAULT_SERVICE_BINARY_NAME;
export const DEFAULT_AGENT_RELEASE_URL = `https://github.com/esparexin/SnapPrint/releases/download/v${DEFAULT_SERVICE_VERSION}/${DEFAULT_SERVICE_BINARY_NAME}`;

export function getAgentDownloadUrl(): string {
  const b = getApiBaseUrl();
  if (
    b.includes('onrender.com') ||
    (typeof window !== 'undefined' && window.location?.hostname.includes('palnadu.dev'))
  ) {
    return DEFAULT_AGENT_RELEASE_URL;
  }
  return `${b}/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`;
}

export function getServiceDownloadUrl(): string {
  return getAgentDownloadUrl();
}

export class PrinterApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string,
    public errors?: string[]
  ) {
    super(message);
    this.name = 'PrinterApiError';
  }
}

async function handleResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new PrinterApiError(data?.message || fallbackMsg, res.status, data?.code);
  return data;
}

async function mutateStudioJson<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  fallbackMsg: string,
  fetchImpl: typeof fetch,
  body?: unknown
): Promise<T> {
  const res = await fetchImpl(`${getApiBaseUrl()}${path}`, {
    method,
    ...(body !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
    credentials: 'include',
  });
  const data = await handleResponse<T>(res, fallbackMsg);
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
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/printers`;
  const res = await fetchImpl(url, { method: 'GET', credentials: 'include', cache: 'no-store' });
  return handleResponse(res, 'Failed to fetch studio printers');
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
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/devices`;
  const res = await fetchImpl(url, { method: 'GET', credentials: 'include', cache: 'no-store' });
  return handleResponse(res, 'Failed to fetch studio devices');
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

export function clearFleetStatusCache(): void {
  cachedFleetPromise = null;
}
export const resetFleetStatusCacheForTests = clearFleetStatusCache;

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
