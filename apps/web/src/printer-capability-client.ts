import {
  ConfirmPrinterCapabilityRequest,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  StandardPaperSizeDefinition,
  UpdateCustomPaperSizeRequest,
  UpdatePrinterConfigurationRequest,
} from '@snapprint/contracts';
import {
  clearFleetStatusCache,
  getApiBaseUrl,
  PrinterApiError,
  StudioPrinter,
} from './printer-client.js';

export interface StudioPaperSizesResponse {
  standard: StandardPaperSizeDefinition[];
  custom: CustomPaperSize[];
  enabledSizes?: string[];
  adminManagedConfig?: boolean;
}

const paperSizesCache = new Map<
  string,
  { timestamp: number; promise: Promise<StudioPaperSizesResponse> }
>();

export function clearPaperSizesCache(studioId?: string): void {
  if (studioId) paperSizesCache.delete(studioId);
  else paperSizesCache.clear();
}

async function requestCapability<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  fallbackMsg: string,
  fetchImpl: typeof fetch,
  body?: unknown,
  studioIdToInvalidate?: string
): Promise<T> {
  const res = await fetchImpl(`${getApiBaseUrl()}${path}`, {
    method,
    ...(body !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
    credentials: 'include',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(data?.message || fallbackMsg, res.status, data?.code);
  }
  if (studioIdToInvalidate) clearPaperSizesCache(studioIdToInvalidate);
  if (method !== 'GET') clearFleetStatusCache();
  return data;
}

export async function confirmPrinterCapability(
  studioId: string,
  printerId: string,
  payload: ConfirmPrinterCapabilityRequest,
  fetchImpl: typeof fetch = fetch
): Promise<{
  success: boolean;
  printerId: string;
  duplexSupport: string;
  capabilityProvenance: string;
}> {
  return requestCapability(
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/capabilities/confirm`,
    'Failed to confirm printer capability',
    fetchImpl,
    payload
  );
}

export async function unbindAgentDevice(
  studioId: string,
  deviceId: string,
  reason?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; deviceId: string; status: string }> {
  return requestCapability(
    'POST',
    `/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}/unbind`,
    'Failed to unbind workstation computer',
    fetchImpl,
    { reason: reason || 'Workstation migration' }
  );
}

export async function deleteAgentDevice(
  studioId: string,
  deviceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; deviceId: string }> {
  return requestCapability(
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}`,
    'Failed to delete workstation device',
    fetchImpl
  );
}

export async function fetchStudioPaperSizes(
  studioId: string,
  printerId?: string,
  fetchImpl: typeof fetch = fetch
): Promise<StudioPaperSizesResponse> {
  const query = printerId ? `?printerId=${encodeURIComponent(printerId)}` : '';
  const path = `/studios/${encodeURIComponent(studioId)}/paper-sizes${query}`;
  const run = () =>
    requestCapability<StudioPaperSizesResponse>(
      'GET',
      path,
      'Failed to fetch paper sizes',
      fetchImpl
    );
  if (!printerId && fetchImpl === fetch) {
    const now = Date.now();
    const cached = paperSizesCache.get(studioId);
    if (cached && now - cached.timestamp < 30_000) return cached.promise;
    const promise = run().catch((err) => {
      if (paperSizesCache.get(studioId)?.promise === promise) paperSizesCache.delete(studioId);
      throw err;
    });
    paperSizesCache.set(studioId, { timestamp: now, promise });
    return promise;
  }
  return run();
}

export async function createCustomPaperSize(
  studioId: string,
  payload: CreateCustomPaperSizeRequest,
  fetchImpl: typeof fetch = fetch
): Promise<CustomPaperSize> {
  return requestCapability(
    'POST',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes`,
    'Failed to create custom paper size',
    fetchImpl,
    payload,
    studioId
  );
}

export async function updateCustomPaperSize(
  studioId: string,
  id: string,
  payload: UpdateCustomPaperSizeRequest,
  fetchImpl: typeof fetch = fetch
): Promise<CustomPaperSize> {
  return requestCapability(
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}`,
    'Failed to update custom paper size',
    fetchImpl,
    payload,
    studioId
  );
}

export async function toggleCustomPaperSize(
  studioId: string,
  id: string,
  isEnabled: boolean,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; id: string; isEnabled: boolean }> {
  return requestCapability(
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}/toggle`,
    'Failed to toggle custom paper size',
    fetchImpl,
    { isEnabled },
    studioId
  );
}

export async function deleteCustomPaperSize(
  studioId: string,
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; id: string }> {
  return requestCapability(
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}`,
    'Failed to delete custom paper size',
    fetchImpl,
    undefined,
    studioId
  );
}

export async function updatePrinterConfiguration(
  studioId: string,
  printerId: string,
  payload: UpdatePrinterConfigurationRequest,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; printer: StudioPrinter }> {
  return requestCapability(
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/configuration`,
    'Failed to update printer configuration',
    fetchImpl,
    payload
  );
}
