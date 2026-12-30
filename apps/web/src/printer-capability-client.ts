import {
  ConfirmPrinterCapabilityRequest,
  ConfirmPrinterCapabilityResponse,
  ConfirmPrinterCapabilityResponseSchema,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  CustomPaperSizeSchema,
  DeleteCustomPaperSizeResponse,
  DeleteCustomPaperSizeResponseSchema,
  DeleteDeviceResponse,
  DeleteDeviceResponseSchema,
  PrinterConfigurationUpdateResponse,
  PrinterConfigurationUpdateResponseSchema,
  StudioPaperSizesResponse,
  StudioPaperSizesResponseSchema,
  ToggleCustomPaperSizeResponse,
  ToggleCustomPaperSizeResponseSchema,
  UnbindDeviceResponse,
  UnbindDeviceResponseSchema,
  UpdateCustomPaperSizeRequest,
  UpdatePrinterConfigurationRequest,
} from '@snapprint/contracts';
import { requestApiJson, SchemaParser } from './api-client.js';
import { createPrinterError, PrinterApiError } from './printer-client.js';

import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests';
import { browserRequests } from './request-store';

export type { StudioPaperSizesResponse } from '@snapprint/contracts';

async function requestCapability<T>(
  studioId: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  fallbackMessage: string,
  fetchImpl: typeof fetch,
  body?: unknown,
  invalidatesPaperSizes = false,
  skipInvalidation = false,
  schema?: SchemaParser<T>
): Promise<T> {
  const fleetKey = operatorRequestKey(studioId, 'fleet');
  const sizesKey = operatorRequestKey(studioId, 'paper-sizes');
  const data = await requestApiJson<T, PrinterApiError>(path, {
    method,
    credentials: 'include',
    ...(body !== undefined ? { json: body } : {}),
    fetchImpl,
    createError: createPrinterError,
    fallbackMessage,
    schema,
  });
  if (!skipInvalidation) {
    if (invalidatesPaperSizes) browserRequests.invalidate(sizesKey);
    browserRequests.invalidate(fleetKey);
  }
  return data;
}

export async function confirmPrinterCapability(
  studioId: string,
  printerId: string,
  payload: ConfirmPrinterCapabilityRequest,
  fetchImpl: typeof fetch = fetch
): Promise<ConfirmPrinterCapabilityResponse> {
  return requestCapability(
    studioId,
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/capabilities/confirm`,
    'Failed to confirm printer capability',
    fetchImpl,
    payload,
    false,
    false,
    ConfirmPrinterCapabilityResponseSchema
  );
}

export async function unbindAgentDevice(
  studioId: string,
  deviceId: string,
  reason?: string,
  fetchImpl: typeof fetch = fetch
): Promise<UnbindDeviceResponse> {
  return requestCapability(
    studioId,
    'POST',
    `/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}/unbind`,
    'Failed to unbind workstation computer',
    fetchImpl,
    { reason: reason || 'Workstation migration' },
    false,
    false,
    UnbindDeviceResponseSchema
  );
}

export async function deleteAgentDevice(
  studioId: string,
  deviceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<DeleteDeviceResponse> {
  return requestCapability(
    studioId,
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/devices/${encodeURIComponent(deviceId)}`,
    'Failed to delete workstation device',
    fetchImpl,
    undefined,
    false,
    false,
    DeleteDeviceResponseSchema
  );
}

export function clearPaperSizesCache(studioId: string) {
  browserRequests.invalidate(operatorRequestKey(studioId, 'paper-sizes'));
}

export function fetchStudioPaperSizes(
  studioId: string,
  printerId?: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<StudioPaperSizesResponse> {
  const query = printerId ? `?printerId=${encodeURIComponent(printerId)}` : '';
  const load = (signal: AbortSignal) =>
    requestApiJson<StudioPaperSizesResponse, PrinterApiError>(
      `/studios/${encodeURIComponent(studioId)}/paper-sizes${query}`,
      {
        credentials: 'include',
        fetchImpl,
        signal,
        createError: createPrinterError,
        fallbackMessage: 'Failed to fetch paper sizes',
        schema: StudioPaperSizesResponseSchema,
      }
    );
  return signal
    ? load(signal)
    : browserRequests.read(operatorRequestKey(studioId, 'paper-sizes', printerId ?? ''), load, {
        staleMs: STUDIO_RECONCILE_MS,
      });
}

export async function createCustomPaperSize(
  studioId: string,
  payload: CreateCustomPaperSizeRequest,
  fetchImpl: typeof fetch = fetch,
  skipInvalidation = false
): Promise<CustomPaperSize> {
  return requestCapability(
    studioId,
    'POST',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes`,
    'Failed to create custom paper size',
    fetchImpl,
    payload,
    true,
    skipInvalidation,
    CustomPaperSizeSchema
  );
}

export async function updateCustomPaperSize(
  studioId: string,
  id: string,
  payload: UpdateCustomPaperSizeRequest,
  fetchImpl: typeof fetch = fetch,
  skipInvalidation = false
): Promise<CustomPaperSize> {
  return requestCapability(
    studioId,
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}`,
    'Failed to update custom paper size',
    fetchImpl,
    payload,
    true,
    skipInvalidation,
    CustomPaperSizeSchema
  );
}

export async function toggleCustomPaperSize(
  studioId: string,
  id: string,
  isEnabled: boolean,
  fetchImpl: typeof fetch = fetch
): Promise<ToggleCustomPaperSizeResponse> {
  return requestCapability(
    studioId,
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}/toggle`,
    'Failed to toggle custom paper size',
    fetchImpl,
    { isEnabled },
    true,
    false,
    ToggleCustomPaperSizeResponseSchema
  );
}

export async function deleteCustomPaperSize(
  studioId: string,
  id: string,
  fetchImpl: typeof fetch = fetch,
  skipInvalidation = false
): Promise<DeleteCustomPaperSizeResponse> {
  return requestCapability(
    studioId,
    'DELETE',
    `/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(id)}`,
    'Failed to delete custom paper size',
    fetchImpl,
    undefined,
    true,
    skipInvalidation,
    DeleteCustomPaperSizeResponseSchema
  );
}

export async function updatePrinterConfiguration(
  studioId: string,
  printerId: string,
  payload: UpdatePrinterConfigurationRequest,
  fetchImpl: typeof fetch = fetch,
  skipInvalidation = false
): Promise<PrinterConfigurationUpdateResponse> {
  return requestCapability(
    studioId,
    'PATCH',
    `/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/configuration`,
    'Failed to update printer configuration',
    fetchImpl,
    payload,
    false,
    skipInvalidation,
    PrinterConfigurationUpdateResponseSchema
  );
}
