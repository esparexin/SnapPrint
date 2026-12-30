'use client';

import { useEffect, useState } from 'react';
import {
  adminRequestKey,
  ADMIN_REPORT_PAGE_SIZE,
  ADMIN_RETAIN_MS,
  ADMIN_STALE_MS,
} from '../../src/admin-requests';
import {
  getAdminStudioReportSummary,
  listAdminStudioOrders,
  listAdminStudioPrintJobs,
} from '../../src/platform-admin-printer-client';
import { useServerRequest } from '../hooks/use-server-request';

export function useAdminStudioReports(studioId: string | null) {
  const [orderSkip, setOrderSkip] = useState(0);
  const [jobSkip, setJobSkip] = useState(0);
  const summaryPolicy = { staleMs: ADMIN_STALE_MS, retainMs: ADMIN_RETAIN_MS };
  const tablePolicy = {
    staleMs: ADMIN_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
    keepPrevious: true,
    retainScope: studioId ?? 'none',
  };
  const limit = ADMIN_REPORT_PAGE_SIZE;

  useEffect(() => {
    setOrderSkip(0);
    setJobSkip(0);
  }, [studioId]);

  const summary = useServerRequest(
    studioId ? adminRequestKey('reports', studioId, 'summary') : null,
    (signal) => getAdminStudioReportSummary(studioId!, fetch, signal),
    summaryPolicy
  );
  const orders = useServerRequest(
    studioId ? adminRequestKey('reports', studioId, 'orders', limit, orderSkip) : null,
    (signal) => listAdminStudioOrders(studioId!, { limit, skip: orderSkip }, fetch, signal),
    tablePolicy
  );
  const jobs = useServerRequest(
    studioId ? adminRequestKey('reports', studioId, 'jobs', limit, jobSkip) : null,
    (signal) => listAdminStudioPrintJobs(studioId!, { limit, skip: jobSkip }, fetch, signal),
    tablePolicy
  );

  useEffect(() => {
    if (orders.data && orderSkip > 0 && orderSkip >= orders.data.total) {
      setOrderSkip(Math.max(0, Math.floor(Math.max(0, orders.data.total - 1) / limit) * limit));
    }
  }, [orders.data, orderSkip, limit]);

  useEffect(() => {
    if (jobs.data && jobSkip > 0 && jobSkip >= jobs.data.total) {
      setJobSkip(Math.max(0, Math.floor(Math.max(0, jobs.data.total - 1) / limit) * limit));
    }
  }, [jobs.data, jobSkip, limit]);

  const readError = summary.error ?? orders.error ?? jobs.error;
  return {
    report: summary.data ?? null,
    orders: { items: orders.data?.orders ?? [], total: orders.data?.total ?? 0 },
    jobs: { items: jobs.data?.jobs ?? [], total: jobs.data?.total ?? 0 },
    orderSkip,
    jobSkip,
    setOrderSkip,
    setJobSkip,
    error: readError instanceof Error ? readError.message : null,
  };
}
