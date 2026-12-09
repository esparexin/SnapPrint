'use client';

import { useEffect, useMemo, useState } from 'react';
import { PlatformStudioItem, SubscriptionPlanDefinition } from '@snapprint/contracts';
import {
  computeTierCounts,
  filterStudiosByPlan,
  sortStudios,
  SubscriptionSortColumn,
  SortDirection,
} from './admin-subscription-helpers';
import {
  listPlatformSubscriptionPlans,
  notifyStudioSubscription,
} from '../../src/platform-plans-client';

export function useAdminSubscriptions(studios: PlatformStudioItem[]) {
  const [plans, setPlans] = useState<SubscriptionPlanDefinition[]>([]);
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [sortCol, setSortCol] = useState<SubscriptionSortColumn>('studio');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  const [pendingNotifyStudio, setPendingNotifyStudio] = useState<PlatformStudioItem | null>(null);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifying, setNotifying] = useState(false);

  useEffect(() => {
    let active = true;
    listPlatformSubscriptionPlans()
      .then((res) => {
        if (active && Array.isArray(res.plans)) setPlans(res.plans);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => computeTierCounts(studios), [studios]);
  const filtered = useMemo(
    () => filterStudiosByPlan(studios, query, planFilter),
    [studios, query, planFilter]
  );
  const sorted = useMemo(
    () => sortStudios(filtered, sortCol, sortDir),
    [filtered, sortCol, sortDir]
  );

  const handleSort = (col: SubscriptionSortColumn) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const handleNotify = (studio: PlatformStudioItem) => {
    setPendingNotifyStudio(studio);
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

  const cancelNotify = () => {
    if (!notifying) {
      setPendingNotifyStudio(null);
    }
  };

  const clearNotifyError = () => {
    setNotifyError(null);
  };

  return {
    plans,
    query,
    setQuery,
    planFilter,
    setPlanFilter,
    sortCol,
    sortDir,
    handleSort,
    notifyMsg,
    pendingNotifyStudio,
    notifyError,
    notifying,
    counts,
    sorted,
    handleNotify,
    confirmNotify,
    cancelNotify,
    clearNotifyError,
  };
}
