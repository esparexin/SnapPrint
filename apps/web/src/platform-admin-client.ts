import {
  AdminOverrideSubscriptionRequest,
  AdminOverrideSubscriptionRequestSchema,
  AdminOverrideSubscriptionResponse,
  AdminOverrideSubscriptionResponseSchema,
  CreatePlatformAdminUserRequest,
  CreatePlatformAdminUserRequestSchema,
  CreatePlatformAdminUserResponse,
  CreatePlatformAdminUserResponseSchema,
  ListPlatformStudiosQuery,
  ListPlatformStudiosResponse,
  ListPlatformStudiosResponseSchema,
  PlatformMetricsResponse,
  PlatformMetricsResponseSchema,
  PlatformStudioDetailsResponse,
  PlatformStudioDetailsResponseSchema,
  UpdatePlatformStudioStatusRequest,
  UpdatePlatformStudioStatusRequestSchema,
  UpdatePlatformStudioStatusResponse,
  UpdatePlatformStudioStatusResponseSchema,
  UpdatePlatformUserStatusRequest,
  UpdatePlatformUserStatusRequestSchema,
  UpdatePlatformUserStatusResponse,
  UpdatePlatformUserStatusResponseSchema,
} from '@snapprint/contracts';
import { adminRequestKey } from './admin-requests.js';
import {
  adminRequestJson,
  buildAdminQueryString as buildQs,
  createPlatformAdminError,
  getApiBaseUrl,
  PlatformAdminApiError,
} from './platform-admin-transport.js';

export { adminRequestJson, createPlatformAdminError, getApiBaseUrl, PlatformAdminApiError };
export {
  listDeletedUsers,
  listPlatformAuditLogs,
  listPlatformStudioOptions,
  listPlatformSubscriptions,
  listPlatformUsers,
} from './platform-admin-directory-client.js';

export function getPlatformMetrics(
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PlatformMetricsResponse> {
  return adminRequestJson(
    '/admin/metrics',
    { method: 'GET', signal },
    customFetch,
    PlatformMetricsResponseSchema
  );
}

export function listPlatformStudios(
  query: ListPlatformStudiosQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformStudiosResponse> {
  const qs = buildQs({
    status: query.status,
    search: query.search,
    sortDir: query.sortDir,
    limit: query.limit || undefined,
    skip: query.skip || undefined,
  });
  return adminRequestJson(
    `/admin/studios${qs}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformStudiosResponseSchema
  );
}

export function updatePlatformStudioStatus(
  studioId: string,
  payload: UpdatePlatformStudioStatusRequest,
  customFetch: typeof fetch = fetch
): Promise<UpdatePlatformStudioStatusResponse> {
  const validated = UpdatePlatformStudioStatusRequestSchema.parse(payload);
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/status`,
    { method: 'PATCH', body: JSON.stringify(validated) },
    customFetch,
    UpdatePlatformStudioStatusResponseSchema,
    [
      adminRequestKey('studios'),
      adminRequestKey('studio-options'),
      adminRequestKey('subscriptions'),
      adminRequestKey('metrics'),
      adminRequestKey('audit'),
      adminRequestKey('studio-details', studioId),
    ]
  );
}

export function createPlatformAdminUser(
  payload: CreatePlatformAdminUserRequest,
  customFetch: typeof fetch = fetch
): Promise<CreatePlatformAdminUserResponse> {
  const validated = CreatePlatformAdminUserRequestSchema.parse(payload);
  return adminRequestJson(
    '/admin/users',
    { method: 'POST', body: JSON.stringify(validated) },
    customFetch,
    CreatePlatformAdminUserResponseSchema,
    [adminRequestKey('users'), adminRequestKey('audit')]
  );
}

export function updatePlatformUserStatus(
  userId: string,
  status: 'active' | 'suspended',
  customFetch: typeof fetch = fetch
): Promise<UpdatePlatformUserStatusResponse> {
  const validated = UpdatePlatformUserStatusRequestSchema.parse({
    status,
  } satisfies UpdatePlatformUserStatusRequest);
  return adminRequestJson(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    { method: 'PATCH', body: JSON.stringify(validated) },
    customFetch,
    UpdatePlatformUserStatusResponseSchema,
    [adminRequestKey('users'), adminRequestKey('audit')]
  );
}

export function getPlatformStudioDetails(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PlatformStudioDetailsResponse> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/details`,
    { method: 'GET', signal },
    customFetch,
    PlatformStudioDetailsResponseSchema
  );
}

export function overridePlatformStudioSubscription(
  studioId: string,
  payload: AdminOverrideSubscriptionRequest,
  customFetch: typeof fetch = fetch
): Promise<AdminOverrideSubscriptionResponse> {
  const validated = AdminOverrideSubscriptionRequestSchema.parse(payload);
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/subscription`,
    { method: 'POST', body: JSON.stringify(validated) },
    customFetch,
    AdminOverrideSubscriptionResponseSchema,
    [
      adminRequestKey('studios'),
      adminRequestKey('subscriptions'),
      adminRequestKey('studio-details', studioId),
      adminRequestKey('audit'),
    ]
  );
}
