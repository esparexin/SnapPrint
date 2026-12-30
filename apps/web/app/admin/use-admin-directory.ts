'use client';

import { useEffect, useState } from 'react';
import { PlatformDirectoryStatusFilterSchema } from '@snapprint/contracts';
import {
  ADMIN_DIRECTORY_PAGE_SIZE,
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
} from '../../src/admin-requests';
import { adminStudioDirectoryRequest } from '../../src/admin-studio-directory';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';
import { AdminTabType, readAdminUrlParam, syncAdminUrlParams } from './admin-tab-route';

function readInitialStatus(): string {
  const raw = readAdminUrlParam('status');
  const parsed = PlatformDirectoryStatusFilterSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'all';
}

function readInitialPage(): number {
  const raw = Number(readAdminUrlParam('page'));
  return Number.isInteger(raw) && raw >= 1 ? raw : 1;
}

export function useAdminDirectory(tab: AdminTabType, enabled: boolean) {
  const [statusFilter, setStatusFilter] = useState(readInitialStatus);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPageState] = useState(readInitialPage);
  const overview = tab === 'overview';
  const { debouncedValue: search, pending: searchPending } = useDebouncedValue(searchTerm);

  const status = PlatformDirectoryStatusFilterSchema.safeParse(statusFilter);
  const request = adminStudioDirectoryRequest(
    overview
      ? {
          status: status.success ? status.data : undefined,
          search: search || undefined,
          limit: ADMIN_DIRECTORY_PAGE_SIZE,
          skip: (page - 1) * ADMIN_DIRECTORY_PAGE_SIZE,
        }
      : {}
  );
  const response = useServerRequest(enabled ? request.key : null, request.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: 'directory',
  });
  const total = response.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_DIRECTORY_PAGE_SIZE));

  useEffect(() => {
    if (overview && response.data && page > totalPages) {
      setPageState(totalPages);
      syncAdminUrlParams({ page: totalPages > 1 ? String(totalPages) : null });
    }
  }, [overview, response.data, page, totalPages]);

  const setPage = (nextPage: number) => {
    const clamped = Math.max(1, nextPage);
    setPageState(clamped);
    if (overview) syncAdminUrlParams({ page: clamped > 1 ? String(clamped) : null });
  };

  return {
    studios: response.data?.studios ?? [],
    totalStudios: total,
    totalPages,
    page,
    setPage,
    loading: response.loading,
    fetching: Boolean(overview && (searchPending || response.fetching)),
    error: response.error,
    statusFilter,
    searchTerm,
    handleDirectoryFilter: (nextStatus: string, nextSearch: string) => {
      const normalizedStatus = nextStatus || 'all';
      setStatusFilter(normalizedStatus);
      setSearchTerm(nextSearch);
      setPageState(1);
      if (overview) {
        syncAdminUrlParams({
          status: normalizedStatus === 'all' ? null : normalizedStatus,
          page: null,
        });
      }
    },
  };
}
