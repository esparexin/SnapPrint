'use client';

import { useEffect, useState } from 'react';
import { StudioStatusSchema } from '@snapprint/contracts';
import { ADMIN_STALE_MS, ADMIN_DIRECTORY_PAGE_SIZE } from '../../src/admin-requests';
import { adminStudioDirectoryRequest } from '../../src/admin-studio-directory';
import { useServerRequest } from '../hooks/use-server-request';
import { AdminTabType } from './admin-tab-route';

const DIRECTORY_SEARCH_DELAY_MS = 250;

export function useAdminDirectory(tab: AdminTabType, enabled: boolean) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const overview = tab === 'overview';
  const pending = overview && searchTerm.trim() !== search;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchTerm.trim()), DIRECTORY_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchTerm]);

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
