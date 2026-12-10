import {
  AllowedMimeType,
  PhotoAsset,
  PhotoAssetListResponseSchema,
  PhotoAssetSchema,
  UploadIntentResponse,
  UploadIntentResponseSchema,
} from '@snapprint/contracts';
import { getApiBaseUrl, requestApiBlob, requestApiJson, requestApiVoid } from './api-client.js';
import { createCustomerError, CustomerApiError } from './customer-client.js';

export function getPhotoPreviewUrl(
  slug: string,
  sessionId: string,
  assetId: string,
  token?: string
): string {
  const base = getApiBaseUrl();
  const path = `${base}/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets/${encodeURIComponent(assetId)}/preview`;
  return token ? `${path}?token=${encodeURIComponent(token)}` : path;
}

export function fetchSessionDocumentBlob(
  slug: string,
  sessionId: string,
  assetId: string,
  token: string,
  signal?: AbortSignal,
  customFetch: typeof fetch = fetch
): Promise<{ blob: Blob; mimeType: string }> {
  return requestApiBlob<CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets/${encodeURIComponent(assetId)}/preview`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
      rethrowAbort: true,
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: (status) => `Failed to load document preview (HTTP ${status})`,
      defaultErrorCode: 'PREVIEW_FAILED',
      networkErrorMessage: 'Failed to connect to preview service',
    }
  );
}

export function requestUploadIntent(
  slug: string,
  sessionId: string,
  fileMeta: { filename: string; fileSizeBytes: number; mimeType: AllowedMimeType },
  token: string,
  customFetch: typeof fetch = fetch
): Promise<UploadIntentResponse> {
  return requestApiJson<UploadIntentResponse, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets/intent`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      json: fileMeta,
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: 'Upload intent authorization failed',
      defaultErrorCode: 'INTENT_FAILED',
      networkErrorMessage: 'Failed to connect to upload intent service',
      schema: UploadIntentResponseSchema,
    }
  );
}

export function uploadPhotoBinary(
  uploadUrl: string,
  file: File,
  token: string,
  abortSignal?: AbortSignal,
  customFetch: typeof fetch = fetch
): Promise<PhotoAsset> {
  const formData = new FormData();
  formData.append('file', file, file.name);

  return requestApiJson<PhotoAsset, CustomerApiError>(uploadUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
    signal: abortSignal,
    fetchImpl: customFetch,
    createError: createCustomerError,
    fallbackMessage: 'Server rejected file upload',
    defaultErrorCode: 'UPLOAD_FAILED',
    networkErrorMessage: 'Network error during file upload',
    networkErrorCode: 'UPLOAD_NETWORK_ERROR',
    onAbortError: () => new CustomerApiError('Upload cancelled by user', 0, 'UPLOAD_ABORTED'),
    schema: PhotoAssetSchema,
  });
}

export async function listSessionPhotos(
  slug: string,
  sessionId: string,
  token: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PhotoAsset[]> {
  const payload = await requestApiJson<{ assets: PhotoAsset[] }, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
      rethrowAbort: true,
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: 'Failed to list session photos',
      defaultErrorCode: 'FETCH_FAILED',
      networkErrorMessage: 'Unable to fetch session photos',
      schema: PhotoAssetListResponseSchema,
    }
  );
  return payload.assets;
}

export async function deleteSessionPhoto(
  slug: string,
  sessionId: string,
  assetId: string,
  token: string,
  customFetch: typeof fetch = fetch
): Promise<void> {
  await requestApiVoid<CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: 'Failed to delete photo asset',
      defaultErrorCode: 'DELETE_FAILED',
      networkErrorMessage: 'Unable to connect to asset delete service',
    }
  );
}
