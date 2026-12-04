import { useCallback, useEffect, useState } from 'react';
import { PrintQueueJobItem, StudioPrintJobsFilter } from '@snapprint/contracts';
import { fetchStudioPrintJobs, requeueStudioPrintJob } from '../../src/print-queue-client';

export function usePrintQueue(studioId: string, refreshSignal: number) {
  const [filter, setFilter] = useState<StudioPrintJobsFilter>('active');
  const [jobs, setJobs] = useState<PrintQueueJobItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  const loadJobs = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchStudioPrintJobs(studioId, { status: filter, limit: 25, skip: 0 });
        setJobs(res.jobs);
        setTotalCount(res.totalCount);
        setError(null);
      } catch (err) {
        if (!silent) setError(err instanceof Error ? err.message : 'Failed to load print queue');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [studioId, filter]
  );

  useEffect(() => {
    void loadJobs(false);
  }, [loadJobs]);

  useEffect(() => {
    if (refreshSignal > 0) void loadJobs(true);
  }, [refreshSignal, loadJobs]);

  async function handleRequeue(jobId: string) {
    setBusyJobId(jobId);
    setError(null);
    try {
      await requeueStudioPrintJob(studioId, jobId);
      await loadJobs(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to requeue print job');
    } finally {
      setBusyJobId(null);
    }
  }

  return { filter, setFilter, jobs, totalCount, loading, error, busyJobId, handleRequeue };
}
