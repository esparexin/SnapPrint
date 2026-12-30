'use client';

import { useEffect, useState } from 'react';
import {
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
} from '../../src/admin-requests';
import { adminAuditLogsRequest } from '../../src/admin-studio-directory';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';

export function useAdminAudit(enabled: boolean) {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const { debouncedValue: search, pending } = useDebouncedValue(searchTerm);

  const req = adminAuditLogsRequest({
    search: search || undefined,
    limit: ADMIN_PAGE_SIZE_DEFAULT,
    skip: (page - 1) * ADMIN_PAGE_SIZE_DEFAULT,
  });
  const res = useServerRequest(enabled ? req.key : null, req.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: 'audit',
  });

  const total = res.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE_DEFAULT));

  useEffect(() => {
    if (enabled && res.data && page > totalPages) setPage(totalPages);
  }, [enabled, res.data, page, totalPages]);

  return {
    logs: res.data?.auditLogs ?? [],
    total,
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
    error: res.error instanceof Error ? res.error.message : null,
  };
}
