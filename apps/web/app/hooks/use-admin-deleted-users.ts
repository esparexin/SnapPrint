'use client';

import { useEffect, useState } from 'react';
import { ADMIN_PAGE_SIZE_DEFAULT, ADMIN_STALE_MS, adminRequestKey } from '../../src/admin-requests';
import { listDeletedUsers } from '../../src/platform-admin-client';
import { useDebouncedValue } from './use-debounced-value';
import { useServerRequest } from './use-server-request';

export function useAdminDeletedUsers(limit = ADMIN_PAGE_SIZE_DEFAULT) {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const { debouncedValue: search, pending, commitImmediate } = useDebouncedValue(searchTerm);
  const skip = (page - 1) * limit;
  const response = useServerRequest(
    !pending ? adminRequestKey('deleted-users', search, limit, skip) : null,
    (signal) => listDeletedUsers({ search: search || undefined, limit, skip }, fetch, signal),
    { staleMs: ADMIN_STALE_MS }
  );
  const total = response.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  useEffect(() => {
    if (response.data && page > totalPages) setPage(totalPages);
  }, [response.data, page, totalPages]);

  return {
    users: response.data?.users ?? [],
    total,
    loading: pending || response.loading,
    error: response.error instanceof Error ? response.error.message : null,
    searchTerm,
    page,
    limit,
    totalPages,
    handleSearchInput: (term: string) => {
      setSearchTerm(term);
      setPage(1);
    },
    handleSearch: (term: string) => {
      const trimmed = term.trim();
      setSearchTerm(term);
      commitImmediate(term);
      if (trimmed === search && page === 1) void response.refresh().catch(() => {});
      else setPage(1);
    },
    handlePageChange: setPage,
  };
}
