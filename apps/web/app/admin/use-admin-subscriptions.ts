'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  PlatformStudioItem,
  SortDirection,
  SubscriptionCategoryFilter,
  SubscriptionCategoryFilterSchema,
  SubscriptionSortColumn,
} from '@snapprint/contracts';
import { ADMIN_PAGE_SIZE_DEFAULT, ADMIN_RETAIN_MS, ADMIN_STALE_MS } from '../../src/admin-requests';
import { adminSubscriptionsRequest } from '../../src/admin-studio-directory';
import { notifyStudioSubscription } from '../../src/platform-plans-client';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useServerRequest } from '../hooks/use-server-request';
import { readAdminUrlParam, syncAdminUrlParams } from './admin-tab-route';
import { computeTierCounts, filterStudiosByPlan, sortStudios } from './admin-subscription-helpers';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';

const EMPTY_COUNTS = { total: 0, active: 0, free: 0, paid: 0, expired: 0, none: 0 };

function readInitialPlanFilter(): SubscriptionCategoryFilter {
  const parsed = SubscriptionCategoryFilterSchema.safeParse(readAdminUrlParam('filter'));
  return parsed.success ? parsed.data : 'all';
}

export function useAdminSubscriptions(staticStudios?: PlatformStudioItem[]) {
  const plans = useAdminPlanCatalog().data?.plans ?? [];
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<SubscriptionCategoryFilter>(readInitialPlanFilter);
  const [sortCol, setSortCol] = useState<SubscriptionSortColumn>('studio');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPageState] = useState(1);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  const [pendingNotifyStudio, setPendingNotifyStudio] = useState<PlatformStudioItem | null>(null);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifying, setNotifying] = useState(false);
  const isControlled = staticStudios !== undefined;
  const { debouncedValue: search, pending } = useDebouncedValue(query);
  const req = adminSubscriptionsRequest({
    filter: planFilter,
    search: search || undefined,
    sortBy: sortCol,
    sortDir,
    limit: ADMIN_PAGE_SIZE_DEFAULT,
    skip: (page - 1) * ADMIN_PAGE_SIZE_DEFAULT,
  });
  const serverRes = useServerRequest(!isControlled ? req.key : null, req.load, {
    staleMs: ADMIN_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: 'subscriptions',
  });
  const total = isControlled ? staticStudios.length : (serverRes.data?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE_DEFAULT));

  useEffect(() => {
    if (!isControlled && serverRes.data && page > totalPages) setPageState(totalPages);
  }, [isControlled, serverRes.data, page, totalPages]);

  const counts = useMemo(
    () =>
      isControlled ? computeTierCounts(staticStudios) : (serverRes.data?.counts ?? EMPTY_COUNTS),
    [isControlled, staticStudios, serverRes.data?.counts]
  );
  const sorted = useMemo(
    () =>
      isControlled
        ? sortStudios(filterStudiosByPlan(staticStudios, query, planFilter), sortCol, sortDir)
        : (serverRes.data?.studios ?? []),
    [isControlled, staticStudios, serverRes.data?.studios, query, planFilter, sortCol, sortDir]
  );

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
    setQuery: (next: string) => (setQuery(next), setPageState(1)),
    planFilter,
    setPlanFilter: (next: SubscriptionCategoryFilter) => {
      setPlanFilter(next);
      setPageState(1);
      if (!isControlled) syncAdminUrlParams({ filter: next === 'all' ? null : next });
    },
    sortCol,
    sortDir,
    handleSort: (col: SubscriptionSortColumn) => {
      setPageState(1);
      if (sortCol === col) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortCol(col);
        setSortDir('asc');
      }
    },
    page,
    setPage: setPageState,
    total,
    totalPages,
    loading: !isControlled && serverRes.loading,
    fetching: !isControlled && (pending || serverRes.fetching),
    error: !isControlled && serverRes.error instanceof Error ? serverRes.error.message : null,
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
