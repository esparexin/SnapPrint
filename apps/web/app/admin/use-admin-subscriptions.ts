'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  PlatformStudioItem,
  SortDirection,
  SubscriptionCategoryFilter,
  SubscriptionSortColumn,
} from '@snapprint/contracts';
import { ADMIN_PAGE_SIZE_DEFAULT, ADMIN_STALE_MS } from '../../src/admin-requests';
import { adminSubscriptionsRequest } from '../../src/admin-studio-directory';
import { notifyStudioSubscription } from '../../src/platform-plans-client';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';
import { computeTierCounts, filterStudiosByPlan, sortStudios } from './admin-subscription-helpers';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';

export function useAdminSubscriptions(staticStudios?: PlatformStudioItem[]) {
  const plans = useAdminPlanCatalog().data?.plans ?? [];
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<SubscriptionCategoryFilter>('all');
  const [sortCol, setSortCol] = useState<SubscriptionSortColumn>('studio');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPage] = useState(1);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  const [pendingNotifyStudio, setPendingNotifyStudio] = useState<PlatformStudioItem | null>(null);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifying, setNotifying] = useState(false);

  const isControlledStatic = staticStudios !== undefined;
  const { debouncedValue: search, pending: searchPending } = useDebouncedValue(query);
  const req = adminSubscriptionsRequest({
    filter: planFilter,
    search: search || undefined,
    sortBy: sortCol,
    sortDir,
    limit: ADMIN_PAGE_SIZE_DEFAULT,
    skip: (page - 1) * ADMIN_PAGE_SIZE_DEFAULT,
  });
  const serverRes = useServerRequest(
    !isControlledStatic && !searchPending ? req.key : null,
    req.load,
    { staleMs: ADMIN_STALE_MS }
  );

  const total = isControlledStatic ? staticStudios.length : (serverRes.data?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE_DEFAULT));

  useEffect(() => {
    if (!isControlledStatic && serverRes.data && page > totalPages) setPage(totalPages);
  }, [isControlledStatic, serverRes.data, page, totalPages]);

  const counts = useMemo(
    () =>
      isControlledStatic
        ? computeTierCounts(staticStudios)
        : (serverRes.data?.counts ?? {
            total: 0,
            active: 0,
            free: 0,
            paid: 0,
            expired: 0,
            none: 0,
          }),
    [isControlledStatic, staticStudios, serverRes.data?.counts]
  );

  const sorted = useMemo(() => {
    if (!isControlledStatic) return serverRes.data?.studios ?? [];
    const filtered = filterStudiosByPlan(staticStudios, query, planFilter);
    return sortStudios(filtered, sortCol, sortDir);
  }, [
    isControlledStatic,
    staticStudios,
    serverRes.data?.studios,
    query,
    planFilter,
    sortCol,
    sortDir,
  ]);

  const handleSort = (col: SubscriptionSortColumn) => {
    setPage(1);
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setPage(1);
  };

  const handleFilterChange = (nextFilter: SubscriptionCategoryFilter) => {
    setPlanFilter(nextFilter);
    setPage(1);
  };

  const confirmNotify = async () => {
    if (!pendingNotifyStudio) return;
    setNotifying(true);
    setNotifyError(null);
    try {
      const res = await notifyStudioSubscription(pendingNotifyStudio.id);
      setNotifyMsg(res.message || `Notification email sent to ${pendingNotifyStudio.name}`);
      setPendingNotifyStudio(null);
      setTimeout(() => setNotifyMsg(null), 4000);
    } catch (err) {
      setNotifyError(err instanceof Error ? err.message : 'Failed to send notification');
    } finally {
      setNotifying(false);
    }
  };

  return {
    plans,
    query,
    setQuery: handleQueryChange,
    planFilter,
    setPlanFilter: handleFilterChange,
    sortCol,
    sortDir,
    handleSort,
    page,
    setPage,
    total,
    totalPages,
    loading: !isControlledStatic && (searchPending || serverRes.loading),
    error: !isControlledStatic && serverRes.error instanceof Error ? serverRes.error.message : null,
    notifyMsg,
    pendingNotifyStudio,
    notifyError,
    notifying,
    counts,
    sorted,
    handleNotify: (studio: PlatformStudioItem) => setPendingNotifyStudio(studio),
    confirmNotify,
    cancelNotify: () => !notifying && setPendingNotifyStudio(null),
    clearNotifyError: () => setNotifyError(null),
  };
}
