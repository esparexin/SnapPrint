import { useCallback, useEffect, useState } from 'react';
import { StudioPrintJobsFilter } from '@snapprint/contracts';
import { fetchStudioPrintJobs, requeueStudioPrintJob } from '../../src/print-queue-client';
import {
  invalidateOperatorMutation,
  operatorRequestKey,
  ORDER_POLL_MS,
  STUDIO_RECONCILE_MS,
} from '../../src/operator-requests';
import { useDebouncedValue } from './use-debounced-value';
import { useServerRequest } from './use-server-request';

export const PRINT_QUEUE_PAGE_SIZE = 25;

export function usePrintQueue(studioId: string, live: boolean) {
  const [filter, setFilterState] = useState<StudioPrintJobsFilter>('active');
  const [searchTerm, setSearchTermState] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const { debouncedValue: debouncedSearch } = useDebouncedValue(searchTerm);
  const skip = Math.max(0, page - 1) * PRINT_QUEUE_PAGE_SIZE;
  const key = operatorRequestKey(
    studioId,
    'jobs',
    filter,
    PRINT_QUEUE_PAGE_SIZE,
    skip,
    debouncedSearch
  );
  const jobs = useServerRequest(
    key,
    (signal) =>
      fetchStudioPrintJobs(
        studioId,
        {
          status: filter,
          limit: PRINT_QUEUE_PAGE_SIZE,
          skip,
          search: debouncedSearch || undefined,
        },
        fetch,
        signal
      ),
    {
      staleMs: ORDER_POLL_MS,
      pollMs: live ? STUDIO_RECONCILE_MS : ORDER_POLL_MS,
      keepPrevious: true,
      retainScope: studioId,
    }
  );

  useEffect(() => {
    setPage(1);
    setSearchTermState('');
  }, [studioId]);

  useEffect(() => {
    if (!jobs.data) return;
    const totalPages = Math.max(1, Math.ceil(jobs.data.totalCount / PRINT_QUEUE_PAGE_SIZE));
    if (page > totalPages) setPage(totalPages);
  }, [jobs.data, page]);

  const setFilter = useCallback((next: StudioPrintJobsFilter) => {
    setFilterState(next);
    setPage(1);
  }, []);

  const setSearchTerm = useCallback((next: string) => {
    setSearchTermState(next);
    setPage(1);
  }, []);

  async function handleRequeue(jobId: string) {
    setBusyJobId(jobId);
    setError(null);
    try {
      await requeueStudioPrintJob(studioId, jobId);
      invalidateOperatorMutation(key, 'jobs', 'orders', 'metrics');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to requeue print job');
    } finally {
      setBusyJobId(null);
    }
  }

  return {
    filter,
    setFilter,
    searchTerm,
    setSearchTerm,
    page,
    pageSize: PRINT_QUEUE_PAGE_SIZE,
    setPage,
    jobs: jobs.data?.jobs ?? [],
    totalCount: jobs.data?.totalCount ?? 0,
    loading: jobs.loading,
    busyJobId,
    handleRequeue,
    error: error ?? (jobs.error instanceof Error ? jobs.error.message : null),
  };
}
