'use client';

import { useState } from 'react';
import { listDeletedUsers } from '../../src/platform-admin-client';
import { adminRequestKey, ADMIN_STALE_MS } from '../../src/admin-requests';
import { useServerRequest } from './use-server-request';

export function useAdminDeletedUsers(limit = 20) {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const search = searchTerm.trim();
  const skip = (page - 1) * limit;
  const response = useServerRequest(
    adminRequestKey('deleted-users', search, limit, skip),
    (signal) => listDeletedUsers({ search: search || undefined, limit, skip }, fetch, signal),
    { staleMs: ADMIN_STALE_MS }
  );
  const total = response.data?.total ?? 0;

  return {
    users: response.data?.users ?? [],
    total,
    loading: response.loading,
    error: response.error instanceof Error ? response.error.message : null,
    searchTerm,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    handleSearch: (term: string) => {
      if (term.trim() === search && page === 1) void response.refresh().catch(() => {});
      else {
        setSearchTerm(term);
        setPage(1);
      }
    },
    handlePageChange: setPage,
  };
}
