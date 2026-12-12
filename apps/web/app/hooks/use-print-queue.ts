import { useState } from 'react';
import { StudioPrintJobsFilter } from '@snapprint/contracts';
import { fetchStudioPrintJobs, requeueStudioPrintJob } from '../../src/print-queue-client';
import {
  invalidateOperatorMutation,
  operatorRequestKey,
  ORDER_POLL_MS,
  STUDIO_RECONCILE_MS,
} from '../../src/operator-requests';
import { useServerRequest } from './use-server-request';

const PAGE_SIZE = 25;

export function usePrintQueue(studioId: string, live: boolean) {
  const [filter, setFilter] = useState<StudioPrintJobsFilter>('active');
  const [error, setError] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const key = operatorRequestKey(studioId, 'jobs', filter, PAGE_SIZE, 0);
  const jobs = useServerRequest(
    key,
    (signal) =>
      fetchStudioPrintJobs(studioId, { status: filter, limit: PAGE_SIZE, skip: 0 }, fetch, signal),
    { staleMs: ORDER_POLL_MS, pollMs: live ? STUDIO_RECONCILE_MS : ORDER_POLL_MS }
  );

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
    jobs: jobs.data?.jobs ?? [],
    totalCount: jobs.data?.totalCount ?? 0,
    loading: jobs.loading,
    busyJobId,
    handleRequeue,
    error: error ?? (jobs.error instanceof Error ? jobs.error.message : null),
  };
}
