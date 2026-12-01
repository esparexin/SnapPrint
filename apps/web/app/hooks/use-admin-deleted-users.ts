'use client';

import { useCallback, useEffect, useState } from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
import { listDeletedUsers } from '../../src/platform-admin-client';

export function useAdminDeletedUsers(initialLimit = 20) {
  const [users, setUsers] = useState<DeletedUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const limit = initialLimit;

  const loadData = useCallback(
    async (searchQuery?: string, targetPage?: number) => {
      setLoading(true);
      setError(null);
      const activeSearch = searchQuery !== undefined ? searchQuery : searchTerm;
      const activePage = targetPage !== undefined ? targetPage : page;
      const skip = (activePage - 1) * limit;

      try {
        const res = await listDeletedUsers({
          search: activeSearch.trim() || undefined,
          limit,
          skip,
        });
        setUsers(res.users);
        setTotal(res.total);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load deleted accounts');
      } finally {
        setLoading(false);
      }
    },
    [searchTerm, page, limit]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    setPage(1);
    loadData(term, 1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    loadData(searchTerm, newPage);
  };

  return {
    users,
    total,
    loading,
    error,
    searchTerm,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    handleSearch,
    handlePageChange,
    reload: () => loadData(searchTerm, page),
  };
}
