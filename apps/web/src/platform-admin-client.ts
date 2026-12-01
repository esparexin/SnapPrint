import {
  AdminOverrideSubscriptionRequest,
  AdminOverrideSubscriptionResponse,
  CreatePlatformAdminUserRequest,
  ListDeletedUsersQuery,
  ListDeletedUsersResponse,
  ListPlatformAuditLogsResponse,
  ListPlatformStudiosQuery,
  ListPlatformStudiosResponse,
  ListPlatformUsersResponse,
  PlatformMetricsResponse,
  PlatformStudioDetailsResponse,
  PlatformStudioItem,
  PlatformUserItem,
  UpdatePlatformStudioStatusRequest,
  UpdatePlatformUserStatusRequest,
} from '@snapprint/contracts';

import { getApiBaseUrl } from './auth-client.js';

export { getApiBaseUrl };

export class PlatformAdminApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string
  ) {
    super(message);
    this.name = 'PlatformAdminApiError';
  }
}

export async function adminRequestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  let res: Response;
  try {
    res = await customFetch(`${baseUrl}${endpoint}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (err) {
    throw new PlatformAdminApiError(
      err instanceof Error ? err.message : 'Network request failed',
      0,
      'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new PlatformAdminApiError(
      data?.message || `Request failed with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return data as T;
}

export async function getPlatformMetrics(
  customFetch: typeof fetch = fetch
): Promise<PlatformMetricsResponse> {
  return adminRequestJson<PlatformMetricsResponse>(
    '/admin/metrics',
    { method: 'GET' },
    customFetch
  );
}

export async function listPlatformStudios(
  query: ListPlatformStudiosQuery = {},
  customFetch: typeof fetch = fetch
): Promise<ListPlatformStudiosResponse> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip) params.set('skip', String(query.skip));

  const qs = params.toString();
  const endpoint = qs ? `/admin/studios?${qs}` : '/admin/studios';
  return adminRequestJson<ListPlatformStudiosResponse>(endpoint, { method: 'GET' }, customFetch);
}

export async function updatePlatformStudioStatus(
  studioId: string,
  payload: UpdatePlatformStudioStatusRequest,
  customFetch: typeof fetch = fetch
): Promise<{ studio: PlatformStudioItem }> {
  return adminRequestJson<{ studio: PlatformStudioItem }>(
    `/admin/studios/${encodeURIComponent(studioId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function listPlatformAuditLogs(
  limit = 50,
  customFetch: typeof fetch = fetch
): Promise<ListPlatformAuditLogsResponse> {
  return adminRequestJson<ListPlatformAuditLogsResponse>(
    `/admin/audit-logs?limit=${encodeURIComponent(limit)}`,
    { method: 'GET' },
    customFetch
  );
}

export async function listPlatformUsers(
  limit = 50,
  customFetch: typeof fetch = fetch
): Promise<ListPlatformUsersResponse> {
  return adminRequestJson<ListPlatformUsersResponse>(
    `/admin/users?limit=${encodeURIComponent(limit)}`,
    { method: 'GET' },
    customFetch
  );
}

export async function createPlatformAdminUser(
  payload: CreatePlatformAdminUserRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; user: PlatformUserItem }> {
  return adminRequestJson<{ success: boolean; user: PlatformUserItem }>(
    '/admin/users',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function updatePlatformUserStatus(
  userId: string,
  status: 'active' | 'suspended',
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; userId: string; status: 'active' | 'suspended' }> {
  return adminRequestJson<{ success: boolean; userId: string; status: 'active' | 'suspended' }>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status } satisfies UpdatePlatformUserStatusRequest),
    },
    customFetch
  );
}

export async function getPlatformStudioDetails(
  studioId: string,
  customFetch: typeof fetch = fetch
): Promise<PlatformStudioDetailsResponse> {
  return adminRequestJson<PlatformStudioDetailsResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/details`,
    { method: 'GET' },
    customFetch
  );
}

export async function overridePlatformStudioSubscription(
  studioId: string,
  payload: AdminOverrideSubscriptionRequest,
  customFetch: typeof fetch = fetch
): Promise<AdminOverrideSubscriptionResponse> {
  return adminRequestJson<AdminOverrideSubscriptionResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/subscription`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function listDeletedUsers(
  query?: ListDeletedUsersQuery,
  customFetch: typeof fetch = fetch
): Promise<ListDeletedUsersResponse> {
  const params = new URLSearchParams();
  if (query?.search) params.set('search', query.search);
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.skip) params.set('skip', String(query.skip));

  const qs = params.toString();
  const endpoint = qs ? `/admin/deleted-users?${qs}` : '/admin/deleted-users';

  return adminRequestJson<ListDeletedUsersResponse>(endpoint, { method: 'GET' }, customFetch);
}
