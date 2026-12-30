'use client';

import React, { useState } from 'react';
import { OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import { ADMIN_REPORT_PAGE_SIZE } from '../../src/admin-requests';
import { AdminJobsReportTable, AdminOrdersReportTable } from './admin-reports-table-views';
import { AdminTablePagination } from './admin-table-pagination';

interface AdminStudioReportsTablesProps {
  orders: { items: OrderRecord[]; total: number };
  jobs: { items: PrintJobRecord[]; total: number };
  orderSkip: number;
  jobSkip: number;
  onLoadOrdersPage: (skip: number) => void;
  onLoadJobsPage: (skip: number) => void;
}

export function AdminStudioReportsTables({
  orders,
  jobs,
  orderSkip,
  jobSkip,
  onLoadOrdersPage,
  onLoadJobsPage,
}: AdminStudioReportsTablesProps) {
  const [view, setView] = useState<'orders' | 'jobs'>('orders');
  const isOrders = view === 'orders';
  const curSkip = isOrders ? orderSkip : jobSkip;
  const curTotal = isOrders ? orders.total : jobs.total;
  const currentPage = Math.floor(curSkip / ADMIN_REPORT_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(curTotal / ADMIN_REPORT_PAGE_SIZE));

  return (
    <section aria-label="Studio Print Activity History" className="admin-card">
      <div className="admin-card-header">
        <div role="tablist" aria-label="Report History Views" className="admin-tab-group">
          <button
            type="button"
            role="tab"
            aria-selected={isOrders}
            onClick={() => setView('orders')}
            className="admin-tab-pill"
          >
            Orders History ({orders.total})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isOrders}
            onClick={() => setView('jobs')}
            className="admin-tab-pill"
          >
            Print Jobs History ({jobs.total})
          </button>
        </div>
      </div>

      <div className="admin-table-wrap">
        {isOrders ? (
          <AdminOrdersReportTable orders={orders.items} />
        ) : (
          <AdminJobsReportTable jobs={jobs.items} />
        )}
      </div>

      <AdminTablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={curTotal}
        itemLabel={isOrders ? 'orders' : 'print jobs'}
        onPageChange={(nextPage) => {
          const nextSkip = (nextPage - 1) * ADMIN_REPORT_PAGE_SIZE;
          if (isOrders) onLoadOrdersPage(nextSkip);
          else onLoadJobsPage(nextSkip);
        }}
      />
    </section>
  );
}
