import {
  ListPlatformAuditLogsQuery,
  ListPlatformAuditLogsQuerySchema,
  ListPlatformStudioOptionsQuery,
  ListPlatformStudioOptionsQuerySchema,
  ListPlatformStudiosQuery,
  ListPlatformStudiosQuerySchema,
  ListPlatformSubscriptionsQuery,
  ListPlatformSubscriptionsQuerySchema,
  ListPlatformUsersQuery,
  ListPlatformUsersQuerySchema,
} from '@snapprint/contracts';
import { adminRequestKey } from './admin-requests';
import {
  listPlatformAuditLogs,
  listPlatformStudioOptions,
  listPlatformStudios,
  listPlatformSubscriptions,
  listPlatformUsers,
} from './platform-admin-client';

export function adminStudioOptionsRequest(input: ListPlatformStudioOptionsQuery) {
  const query = ListPlatformStudioOptionsQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'studio-options',
    input.search?.trim() ?? '',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformStudioOptions(query.data, fetch, signal);
    },
  };
}

export function adminStudioDirectoryRequest(input: ListPlatformStudiosQuery) {
  const query = ListPlatformStudiosQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'studios',
    input.status ?? '',
    input.search?.trim() ?? '',
    input.sortDir ?? 'desc',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformStudios(query.data, fetch, signal);
    },
  };
}

export function adminSubscriptionsRequest(input: ListPlatformSubscriptionsQuery) {
  const query = ListPlatformSubscriptionsQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'subscriptions',
    input.filter ?? 'all',
    input.search?.trim() ?? '',
    input.sortBy ?? 'studio',
    input.sortDir ?? 'asc',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformSubscriptions(query.data, fetch, signal);
    },
  };
}

export function adminUsersRequest(input: ListPlatformUsersQuery) {
  const query = ListPlatformUsersQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'users',
    input.scope ?? 'all',
    input.search?.trim() ?? '',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformUsers(query.data, fetch, signal);
    },
  };
}

export function adminAuditLogsRequest(input: ListPlatformAuditLogsQuery) {
  const query = ListPlatformAuditLogsQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'audit',
    input.search?.trim() ?? '',
    input.action ?? '',
    input.targetType ?? '',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformAuditLogs(query.data, fetch, signal);
    },
  };
}
