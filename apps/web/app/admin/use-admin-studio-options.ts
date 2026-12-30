'use client';

import { useEffect, useMemo, useState } from 'react';
import { PlatformStudioOption } from '@snapprint/contracts';
import {
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
  ADMIN_STUDIO_OPTIONS_MAX,
  adminRequestKey,
} from '../../src/admin-requests';
import { adminStudioOptionsRequest } from '../../src/admin-studio-directory';
import { listPlatformStudioOptions } from '../../src/platform-admin-client';
import { browserRequests } from '../../src/request-store';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';

export function useAdminStudioOptions(enabled: boolean, searchInput = '') {
  const { debouncedValue: search, pending: searchPending } = useDebouncedValue(searchInput);
  const [extraStudios, setExtraStudios] = useState<PlatformStudioOption[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  useEffect(() => {
    setExtraStudios([]);
    setLoadMoreError(null);
  }, [search]);

  const req = adminStudioOptionsRequest({
    search: search || undefined,
    limit: ADMIN_STUDIO_OPTIONS_MAX,
    skip: 0,
  });

  const query = useServerRequest(enabled ? req.key : null, req.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: 'studio-options',
  });

  const studios = useMemo(() => {
    const base = query.data?.studios ?? [];
    if (extraStudios.length === 0) return base;
    const seen = new Set(base.map((s) => s.id));
    return [...base, ...extraStudios.filter((s) => !seen.has(s.id))];
  }, [query.data?.studios, extraStudios]);

  const total = query.data?.total ?? 0;
  const hasMore = studios.length < total;

  const loadMore = async () => {
    if (!enabled || loadingMore || !hasMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const next = await browserRequests.read(
        adminRequestKey('studio-options', search, ADMIN_STUDIO_OPTIONS_MAX, studios.length),
        (signal) =>
          listPlatformStudioOptions(
            { search: search || undefined, limit: ADMIN_STUDIO_OPTIONS_MAX, skip: studios.length },
            fetch,
            signal
          ),
        { staleMs: ADMIN_REFERENCE_STALE_MS, retainMs: ADMIN_RETAIN_MS }
      );
      setExtraStudios((prev) => [...prev, ...next.studios]);
    } catch (err) {
      setLoadMoreError(err instanceof Error ? err.message : 'Failed to load more studios');
    } finally {
      setLoadingMore(false);
    }
  };

  return {
    studios,
    total,
    hasMore,
    loadMore,
    loading: searchPending || query.loading || query.fetching || loadingMore,
    initialLoading: query.loading,
    fetching: query.fetching,
    error: loadMoreError ?? (query.error instanceof Error ? query.error.message : null),
  };
}
