'use client';

import { useEffect, useState } from 'react';
import { StudioStatusSchema } from '@snapprint/contracts';
import { ADMIN_DIRECTORY_PAGE_SIZE, ADMIN_STALE_MS } from '../../src/admin-requests';
import { adminStudioDirectoryRequest } from '../../src/admin-studio-directory';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';
import { AdminTabType } from './admin-tab-route';

export function useAdminDirectory(tab: AdminTabType, enabled: boolean) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const overview = tab === 'overview';
  const { debouncedValue: search, pending: searchPending } = useDebouncedValue(searchTerm);
  const pending = overview && searchPending;

  const status = StudioStatusSchema.safeParse(statusFilter);
  const request = adminStudioDirectoryRequest(
    overview
      ? {
          status: status.data,
          search: search || undefined,
          limit: ADMIN_DIRECTORY_PAGE_SIZE,
          skip: (page - 1) * ADMIN_DIRECTORY_PAGE_SIZE,
        }
      : {}
  );
  const response = useServerRequest(enabled && !pending ? request.key : null, request.load, {
    staleMs: ADMIN_STALE_MS,
  });
  const total = response.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_DIRECTORY_PAGE_SIZE));

  useEffect(() => {
    if (overview && response.data && page > totalPages) setPage(totalPages);
  }, [overview, response.data, page, totalPages]);

  return {
    studios: response.data?.studios ?? [],
    totalStudios: total,
    totalPages,
    page,
    setPage,
    loading: pending || response.loading,
    fetching: response.fetching,
    error: response.error,
    statusFilter,
    searchTerm,
    handleDirectoryFilter: (nextStatus: string, nextSearch: string) => {
      setStatusFilter(nextStatus || 'all');
      setSearchTerm(nextSearch);
      setPage(1);
    },
  };
}
