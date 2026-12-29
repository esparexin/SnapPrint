import {
  AdminOverrideSubscriptionRequest,
  AdminOverrideSubscriptionResponse,
  AdminOverrideSubscriptionResponseSchema,
  ApiValidationIssue,
  CreatePlatformAdminUserRequest,
  CreatePlatformAdminUserResponse,
  CreatePlatformAdminUserResponseSchema,
  ListDeletedUsersQuery,
  ListDeletedUsersResponse,
  ListDeletedUsersResponseSchema,
  ListPlatformAuditLogsResponse,
  ListPlatformAuditLogsResponseSchema,
  ListPlatformStudiosQuery,
  ListPlatformStudiosResponse,
  ListPlatformStudiosResponseSchema,
  ListPlatformUsersResponse,
  ListPlatformUsersResponseSchema,
  PlatformMetricsResponse,
  PlatformMetricsResponseSchema,
  PlatformStudioDetailsResponse,
  PlatformStudioDetailsResponseSchema,
  UpdatePlatformStudioStatusRequest,
  UpdatePlatformStudioStatusResponse,
  UpdatePlatformStudioStatusResponseSchema,
  UpdatePlatformUserStatusRequest,
  UpdatePlatformUserStatusResponse,
  UpdatePlatformUserStatusResponseSchema,
} from '@snapprint/contracts';

import {
  ApiClientError,
  ErrorFactory,
  getApiBaseUrl,
  requestApiJson,
  SchemaParser,
} from './api-client.js';

import { adminRequestKey } from './admin-requests.js';
import { browserRequests, RequestKey } from './request-store.js';

export { getApiBaseUrl };

export class PlatformAdminApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'PlatformAdminApiError';
  }
}

export const createPlatformAdminError: ErrorFactory<PlatformAdminApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new PlatformAdminApiError(message, statusCode, code, errors, issues);

export async function adminRequestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch,
  schema?: SchemaParser<T>,
  invalidates: readonly RequestKey[] = []
): Promise<T> {
  const result = await requestApiJson<T, PlatformAdminApiError>(endpoint, {
    method: options.method,
    body: options.body,
    signal: options.signal ?? undefined,
    schema,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createPlatformAdminError,
  });
  for (const key of invalidates) browserRequests.invalidate(key);
  return result;
}

export async function getPlatformMetrics(
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PlatformMetricsResponse> {
  return adminRequestJson<PlatformMetricsResponse>(
    '/admin/metrics',
    { method: 'GET', signal },
    customFetch,
    PlatformMetricsResponseSchema
  );
}

export async function listPlatformStudios(
  query: ListPlatformStudiosQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformStudiosResponse> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip) params.set('skip', String(query.skip));

  const qs = params.toString();
  const endpoint = qs ? `/admin/studios?${qs}` : '/admin/studios';
  return adminRequestJson<ListPlatformStudiosResponse>(
    endpoint,
    { method: 'GET', signal },
    customFetch,
    ListPlatformStudiosResponseSchema
  );
}

export async function updatePlatformStudioStatus(
  studioId: string,
  payload: UpdatePlatformStudioStatusRequest,
  customFetch: typeof fetch = fetch
): Promise<UpdatePlatformStudioStatusResponse> {
  return adminRequestJson<UpdatePlatformStudioStatusResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/status`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    customFetch,
    UpdatePlatformStudioStatusResponseSchema,
    [
      adminRequestKey('studios'),
      adminRequestKey('metrics'),
      adminRequestKey('audit'),
      adminRequestKey('studio-details', studioId),
    ]
  );
}

export async function listPlatformAuditLogs(
  limit = 50,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformAuditLogsResponse> {
  return adminRequestJson<ListPlatformAuditLogsResponse>(
    `/admin/audit-logs?limit=${encodeURIComponent(limit)}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformAuditLogsResponseSchema
  );
}

export async function listPlatformUsers(
  limit = 50,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformUsersResponse> {
  return adminRequestJson<ListPlatformUsersResponse>(
    `/admin/users?limit=${encodeURIComponent(limit)}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformUsersResponseSchema
  );
}

export async function createPlatformAdminUser(
  payload: CreatePlatformAdminUserRequest,
  customFetch: typeof fetch = fetch
): Promise<CreatePlatformAdminUserResponse> {
  return adminRequestJson<CreatePlatformAdminUserResponse>(
    '/admin/users',
    { method: 'POST', body: JSON.stringify(payload) },
    customFetch,
    CreatePlatformAdminUserResponseSchema,
    [adminRequestKey('users'), adminRequestKey('audit')]
  );
}

export async function updatePlatformUserStatus(
  userId: string,
  status: 'active' | 'suspended',
  customFetch: typeof fetch = fetch
): Promise<UpdatePlatformUserStatusResponse> {
  return adminRequestJson<UpdatePlatformUserStatusResponse>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status } satisfies UpdatePlatformUserStatusRequest) },
    customFetch,
    UpdatePlatformUserStatusResponseSchema,
    [adminRequestKey('users'), adminRequestKey('audit')]
  );
}

export async function getPlatformStudioDetails(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PlatformStudioDetailsResponse> {
  return adminRequestJson<PlatformStudioDetailsResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/details`,
    { method: 'GET', signal },
    customFetch,
    PlatformStudioDetailsResponseSchema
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
    customFetch,
    AdminOverrideSubscriptionResponseSchema,
    [
      adminRequestKey('studios'),
      adminRequestKey('studio-details', studioId),
      adminRequestKey('audit'),
    ]
  );
}

export async function listDeletedUsers(
  query?: ListDeletedUsersQuery,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListDeletedUsersResponse> {
  const params = new URLSearchParams();
  if (query?.search) params.set('search', query.search);
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.skip) params.set('skip', String(query.skip));

  const qs = params.toString();
  const endpoint = qs ? `/admin/deleted-users?${qs}` : '/admin/deleted-users';

  return adminRequestJson<ListDeletedUsersResponse>(
    endpoint,
    { method: 'GET', signal },
    customFetch,
    ListDeletedUsersResponseSchema
  );
}
