import {
  InviteStaffRequest,
  InviteStaffResponse,
  RevokeStaffResponse,
  StaffMember,
  Studio,
  StudioMetricsResponse,
  StudioSettings,
  UpdateStudioProfileRequest,
} from '@snapprint/contracts';

import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';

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
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createWorkspaceError,
  });
}

const metricsCache = new Map<
  string,
  { timestamp: number; promise: Promise<StudioMetricsResponse> }
>();

export function clearStudioMetricsCache(studioId?: string): void {
  if (studioId) metricsCache.delete(studioId);
  else metricsCache.clear();
}

export async function fetchStudioMetrics(
  studioId: string,
  customFetch?: typeof fetch
): Promise<StudioMetricsResponse> {
  if (customFetch) {
    return requestJson<StudioMetricsResponse>(
      `/studios/${encodeURIComponent(studioId)}/metrics`,
      { method: 'GET' },
      customFetch
    );
  }
  const now = Date.now();
  const cached = metricsCache.get(studioId);
  if (cached && now - cached.timestamp < 10_000) return cached.promise;
  const promise = requestJson<StudioMetricsResponse>(
    `/studios/${encodeURIComponent(studioId)}/metrics`,
    { method: 'GET' }
  ).catch((err) => {
    if (metricsCache.get(studioId)?.promise === promise) metricsCache.delete(studioId);
    throw err;
  });
  metricsCache.set(studioId, { timestamp: now, promise });
  return promise;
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

const studioCache = new Map<
  string,
  { timestamp: number; promise: Promise<{ studio: Studio; role: string; permissions: string[] }> }
>();
let operatorStudiosCache: {
  timestamp: number;
  promise: Promise<Array<{ studio: Studio; role?: string; status?: string }>>;
} | null = null;

export function clearStudioCache(studioId?: string): void {
  if (studioId) studioCache.delete(studioId);
  else studioCache.clear();
  operatorStudiosCache = null;
}

export async function fetchOperatorStudios(
  customFetch?: typeof fetch
): Promise<Array<{ studio: Studio; role?: string; status?: string }>> {
  if (customFetch) {
    return requestJson<Array<{ studio: Studio; role?: string; status?: string }>>(
      '/operator/studios',
      { method: 'GET' },
      customFetch
    );
  }
  const now = Date.now();
  if (operatorStudiosCache && now - operatorStudiosCache.timestamp < 10_000) {
    return operatorStudiosCache.promise;
  }
  const promise = requestJson<Array<{ studio: Studio; role?: string; status?: string }>>(
    '/operator/studios',
    { method: 'GET' }
  ).catch((err) => {
    if (operatorStudiosCache?.promise === promise) operatorStudiosCache = null;
    throw err;
  });
  operatorStudiosCache = { timestamp: now, promise };
  return promise;
}

export async function fetchStudio(
  studioId: string,
  customFetch?: typeof fetch
): Promise<{ studio: Studio; role: string; permissions: string[] }> {
  if (customFetch) {
    return requestJson<{ studio: Studio; role: string; permissions: string[] }>(
      `/studios/${encodeURIComponent(studioId)}`,
      { method: 'GET' },
      customFetch
    );
  }
  const now = Date.now();
  const cached = studioCache.get(studioId);
  if (cached && now - cached.timestamp < 10_000) return cached.promise;
  const promise = requestJson<{ studio: Studio; role: string; permissions: string[] }>(
    `/studios/${encodeURIComponent(studioId)}`,
    { method: 'GET' }
  ).catch((err) => {
    if (studioCache.get(studioId)?.promise === promise) studioCache.delete(studioId);
    throw err;
  });
  studioCache.set(studioId, { timestamp: now, promise });
  return promise;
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
  settings: Partial<StudioSettings>,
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
