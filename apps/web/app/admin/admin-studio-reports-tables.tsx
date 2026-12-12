'use client';

import React, { useState } from 'react';
import { OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import { ADMIN_REPORT_PAGE_SIZE } from '../../src/admin-requests';
import { adminCardStyle, adminTabBtn } from './admin-printer-styles';
import { AdminJobsReportTable, AdminOrdersReportTable } from './admin-reports-table-views';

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

  return (
    <div style={adminCardStyle}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <button type="button" onClick={() => setView('orders')} style={adminTabBtn(isOrders)}>
          Orders History ({orders.total})
        </button>
        <button type="button" onClick={() => setView('jobs')} style={adminTabBtn(!isOrders)}>
          Print Jobs History ({jobs.total})
        </button>
      </div>

      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {isOrders ? (
          <AdminOrdersReportTable orders={orders.items} />
        ) : (
          <AdminJobsReportTable jobs={jobs.items} />
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '10px',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Showing {isOrders ? orders.items.length : jobs.items.length} of {curTotal}{' '}
          {isOrders ? 'orders' : 'print jobs'}
        </span>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            disabled={curSkip === 0}
            onClick={() =>
              isOrders
                ? onLoadOrdersPage(Math.max(0, orderSkip - ADMIN_REPORT_PAGE_SIZE))
                : onLoadJobsPage(Math.max(0, jobSkip - ADMIN_REPORT_PAGE_SIZE))
            }
            style={adminTabBtn(false)}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={curSkip + ADMIN_REPORT_PAGE_SIZE >= curTotal}
            onClick={() =>
              isOrders
                ? onLoadOrdersPage(orderSkip + ADMIN_REPORT_PAGE_SIZE)
                : onLoadJobsPage(jobSkip + ADMIN_REPORT_PAGE_SIZE)
            }
            style={adminTabBtn(false)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
