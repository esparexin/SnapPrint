import {
  ListDeletedUsersQuery,
  ListDeletedUsersResponse,
  ListDeletedUsersResponseSchema,
  ListPlatformAuditLogsQuery,
  ListPlatformAuditLogsResponse,
  ListPlatformAuditLogsResponseSchema,
  ListPlatformStudioOptionsQuery,
  ListPlatformStudioOptionsResponse,
  ListPlatformStudioOptionsResponseSchema,
  ListPlatformSubscriptionsQuery,
  ListPlatformSubscriptionsResponse,
  ListPlatformSubscriptionsResponseSchema,
  ListPlatformUsersQuery,
  ListPlatformUsersResponse,
  ListPlatformUsersResponseSchema,
} from '@snapprint/contracts';
import { adminRequestJson, buildAdminQueryString as buildQs } from './platform-admin-transport.js';

export function listPlatformStudioOptions(
  query: ListPlatformStudioOptionsQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformStudioOptionsResponse> {
  return adminRequestJson(
    `/admin/studios/options${buildQs({
      search: query.search,
      limit: query.limit,
      skip: query.skip || undefined,
    })}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformStudioOptionsResponseSchema
  );
}

export function listPlatformSubscriptions(
  query: ListPlatformSubscriptionsQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformSubscriptionsResponse> {
  const qs = buildQs({
    filter: query.filter,
    search: query.search,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    limit: query.limit,
    skip: query.skip,
  });
  return adminRequestJson(
    `/admin/subscriptions${qs}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformSubscriptionsResponseSchema
  );
}

export function listPlatformAuditLogs(
  queryOrLimit: number | ListPlatformAuditLogsQuery = 50,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformAuditLogsResponse> {
  const q = typeof queryOrLimit === 'number' ? { limit: queryOrLimit } : queryOrLimit;
  const qs = buildQs({
    search: q.search,
    action: q.action,
    targetType: q.targetType,
    limit: q.limit,
    skip: q.skip,
  });
  return adminRequestJson(
    `/admin/audit-logs${qs}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformAuditLogsResponseSchema
  );
}

export function listPlatformUsers(
  queryOrLimit: number | ListPlatformUsersQuery = 50,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListPlatformUsersResponse> {
  const q = typeof queryOrLimit === 'number' ? { limit: queryOrLimit } : queryOrLimit;
  const qs = buildQs({ scope: q.scope, search: q.search, limit: q.limit, skip: q.skip });
  return adminRequestJson(
    `/admin/users${qs}`,
    { method: 'GET', signal },
    customFetch,
    ListPlatformUsersResponseSchema
  );
}

export function listDeletedUsers(
  query?: ListDeletedUsersQuery,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ListDeletedUsersResponse> {
  const qs = buildQs({
    search: query?.search,
    limit: query?.limit || undefined,
    skip: query?.skip || undefined,
  });
  return adminRequestJson(
    `/admin/deleted-users${qs}`,
    { method: 'GET', signal },
    customFetch,
    ListDeletedUsersResponseSchema
  );
}
