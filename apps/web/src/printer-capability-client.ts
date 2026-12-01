import {
  ConfirmPrinterCapabilityRequest,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  StandardPaperSizeDefinition,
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
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/capabilities/confirm`;
  const res = await fetchImpl(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to confirm printer capability',
      res.status,
      data?.code
    );
  }
  return data;
}

export async function unbindAgentDevice(
  studioId: string,
  deviceId: string,
  reason?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; deviceId: string; status: string }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}/unbind`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ reason: reason || 'Workstation migration' }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to unbind workstation computer',
      res.status,
      data?.code
    );
  }
  return data;
}

export async function deleteAgentDevice(
  studioId: string,
  deviceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; deviceId: string }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}`;
  const res = await fetchImpl(url, {
    method: 'DELETE',
    credentials: 'include',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to delete workstation device',
      res.status,
      data?.code
    );
  }
  clearFleetStatusCache();
  return data;
}

const paperSizesCache = new Map<
  string,
  { timestamp: number; promise: Promise<StudioPaperSizesResponse> }
>();

export function clearPaperSizesCache(studioId?: string): void {
  if (studioId) paperSizesCache.delete(studioId);
  else paperSizesCache.clear();
}

export async function fetchStudioPaperSizes(
  studioId: string,
  printerId?: string,
  fetchImpl: typeof fetch = fetch
): Promise<StudioPaperSizesResponse> {
  const query = printerId ? `?printerId=${encodeURIComponent(printerId)}` : '';
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/paper-sizes${query}`;
  const run = async (): Promise<StudioPaperSizesResponse> => {
    const res = await fetchImpl(url, { method: 'GET', credentials: 'include' });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new PrinterApiError(
        data?.message || 'Failed to fetch paper sizes',
        res.status,
        data?.code
      );
    }
    return data;
  };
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
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/paper-sizes`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to create custom paper size',
      res.status,
      data?.code
    );
  }
  clearPaperSizesCache(studioId);
  return data;
}

export async function toggleCustomPaperSize(
  studioId: string,
  id: string,
  isEnabled: boolean,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; id: string; isEnabled: boolean }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}/toggle`;
  const res = await fetchImpl(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ isEnabled }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to toggle custom paper size',
      res.status,
      data?.code
    );
  }
  clearPaperSizesCache(studioId);
  return data;
}

export async function deleteCustomPaperSize(
  studioId: string,
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; id: string }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}`;
  const res = await fetchImpl(url, {
    method: 'DELETE',
    credentials: 'include',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to delete custom paper size',
      res.status,
      data?.code
    );
  }
  clearPaperSizesCache(studioId);
  return data;
}

export async function updatePrinterConfiguration(
  studioId: string,
  printerId: string,
  payload: UpdatePrinterConfigurationRequest,
  fetchImpl: typeof fetch = fetch
): Promise<{ success: boolean; printer: StudioPrinter }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/configuration`;
  const res = await fetchImpl(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PrinterApiError(
      data?.message || 'Failed to update printer configuration',
      res.status,
      data?.code
    );
  }
  clearFleetStatusCache();
  return data;
}
