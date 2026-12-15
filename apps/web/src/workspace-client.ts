import {
  InviteStaffRequest,
  InviteStaffResponse,
  RevokeStaffResponse,
  StaffMember,
  Studio,
  StudioMetricsResponse,
  StudioMetricsResponseSchema,
  UpdateStudioProfileRequest,
  UpdateStudioSettingsRequest,
} from '@snapprint/contracts';

import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';

import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests.js';
import { browserRequests, authenticatedRequestKey } from './request-store.js';

export { getApiBaseUrl };

export class WorkspaceApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string) {
    super(message, statusCode, code);
    this.name = 'WorkspaceApiError';
  }
}

const createWorkspaceError: ErrorFactory<WorkspaceApiError> = (message, statusCode, code) =>
  new WorkspaceApiError(message, statusCode, code);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch
): Promise<T> {
  return requestApiJson<T, WorkspaceApiError>(endpoint, {
    method: options.method,
    body: options.body,
    signal: options.signal ?? undefined,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createWorkspaceError,
  });
}

export function clearStudioMetricsCache(studioId: string) {
  browserRequests.invalidate(operatorRequestKey(studioId, 'metrics'));
}

export function fetchStudioMetrics(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<StudioMetricsResponse> {
  const load = (signal: AbortSignal) =>
    requestApiJson(`/studios/${encodeURIComponent(studioId)}/metrics`, {
      credentials: 'include',
      fetchImpl: customFetch,
      signal,
      schema: StudioMetricsResponseSchema,
      createError: createWorkspaceError,
    });
  return signal
    ? load(signal)
    : browserRequests.read(operatorRequestKey(studioId, 'metrics'), load, {
        staleMs: STUDIO_RECONCILE_MS,
      });
}

export async function fetchStudioStaff(
  studioId: string,
  customFetch?: typeof fetch
): Promise<StaffMember[]> {
  return requestJson<StaffMember[]>(
    `/studios/${encodeURIComponent(studioId)}/staff`,
    { method: 'GET' },
    customFetch
  );
}

const STUDIO_STALE_MS = 10_000;

export function clearStudioCache(studioId?: string): void {
  if (studioId) browserRequests.invalidate(operatorRequestKey(studioId, 'studio'));
  browserRequests.invalidate(authenticatedRequestKey('operator', 'studios'));
}

export function fetchOperatorStudios(customFetch?: typeof fetch) {
  const load = () =>
    requestJson<Array<{ studio: Studio; role?: string; status?: string }>>(
      '/operator/studios',
      { method: 'GET' },
      customFetch
    );
  return customFetch
    ? load()
    : browserRequests.read(authenticatedRequestKey('operator', 'studios'), load, {
        staleMs: STUDIO_STALE_MS,
      });
}

export function fetchStudio(studioId: string, customFetch?: typeof fetch, signal?: AbortSignal) {
  const load = (signal?: AbortSignal) =>
    requestJson<{ studio: Studio; role: string; permissions: string[] }>(
      `/studios/${encodeURIComponent(studioId)}`,
      { method: 'GET', signal },
      customFetch
    );
  return customFetch || signal
    ? load(signal)
    : browserRequests.read(operatorRequestKey(studioId, 'studio'), load, {
        staleMs: STUDIO_STALE_MS,
      });
}

export async function inviteStudioStaff(
  studioId: string,
  payload: InviteStaffRequest,
  customFetch?: typeof fetch
): Promise<InviteStaffResponse> {
  return requestJson<InviteStaffResponse>(
    `/studios/${encodeURIComponent(studioId)}/staff/invite`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function revokeStudioStaff(
  studioId: string,
  staffId: string,
  customFetch?: typeof fetch
): Promise<RevokeStaffResponse> {
  return requestJson<RevokeStaffResponse>(
    `/studios/${encodeURIComponent(studioId)}/staff/${encodeURIComponent(staffId)}`,
    { method: 'DELETE' },
    customFetch
  );
}

export async function updateStudioProfile(
  studioId: string,
  payload: UpdateStudioProfileRequest,
  customFetch?: typeof fetch
): Promise<{ studio: Studio }> {
  clearStudioCache(studioId);
  return requestJson<{ studio: Studio }>(
    `/studios/${encodeURIComponent(studioId)}/profile`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function updateStudioSettings(
  studioId: string,
  settings: UpdateStudioSettingsRequest,
  customFetch?: typeof fetch
): Promise<Studio> {
  clearStudioCache(studioId);
  return requestJson<Studio>(
    `/studios/${encodeURIComponent(studioId)}/settings`,
    {
      method: 'PATCH',
      body: JSON.stringify(settings),
    },
    customFetch
  );
}

export { verifyStudioRazorpay } from './studio-client.js';

export function createFallbackStudio(id: string, slug = '', name = ''): Studio {
  return {
    id,
    slug,
    name: name.trim(),
    status: 'active',
    settings: { currency: 'INR', autoApproveOrders: false, isAcceptingOrders: true },
    createdAt: '',
    updatedAt: '',
  };
}
