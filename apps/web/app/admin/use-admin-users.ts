'use client';

import { useEffect, useState } from 'react';
import { PlatformUserCounts, PlatformUserScopeFilter } from '@snapprint/contracts';
import {
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
} from '../../src/admin-requests';
import { adminUsersRequest } from '../../src/admin-studio-directory';
import { updatePlatformUserStatus } from '../../src/platform-admin-client';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';

const EMPTY_COUNTS: PlatformUserCounts = { all: 0, platform_admin: 0, tenant: 0 };

export function useAdminUsers(enabled: boolean) {
  const [scope, setScope] = useState<PlatformUserScopeFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { debouncedValue: search, pending } = useDebouncedValue(searchTerm);

  const req = adminUsersRequest({
    scope,
    search: search || undefined,
    limit: ADMIN_PAGE_SIZE_DEFAULT,
    skip: (page - 1) * ADMIN_PAGE_SIZE_DEFAULT,
  });
  const res = useServerRequest(enabled ? req.key : null, req.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: 'users',
  });

  const total = res.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE_DEFAULT));

  useEffect(() => {
    if (enabled && res.data && page > totalPages) setPage(totalPages);
  }, [enabled, res.data, page, totalPages]);

  const handleToggleStatus = async (userId: string, targetStatus: 'active' | 'suspended') => {
    setTogglingUserId(userId);
    setActionError(null);
    try {
      await updatePlatformUserStatus(userId, targetStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user status');
    } finally {
      setTogglingUserId(null);
    }
  };

  return {
    users: res.data?.users ?? [],
    total,
    counts: res.data?.counts ?? EMPTY_COUNTS,
    scope,
    setScope: (next: PlatformUserScopeFilter) => {
      setScope(next);
      setPage(1);
    },
    searchTerm,
    setSearchTerm: (next: string) => {
      setSearchTerm(next);
      setPage(1);
    },
    page,
    setPage,
    totalPages,
    loading: enabled && res.loading,
    fetching: enabled && (pending || res.fetching),
    error: actionError ?? (res.error instanceof Error ? res.error.message : null),
    togglingUserId,
    handleToggleStatus,
  };
}
