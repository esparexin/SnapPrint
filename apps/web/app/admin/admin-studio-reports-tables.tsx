'use client';

import React, { useState } from 'react';
import { OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import { adminCardStyle, adminTabBtn } from './admin-printer-styles';
import { AdminJobsReportTable, AdminOrdersReportTable } from './admin-reports-table-views';

interface AdminStudioReportsTablesProps {
  orders: { items: OrderRecord[]; total: number };
  jobs: { items: PrintJobRecord[]; total: number };
  onLoadOrdersPage: (skip: number) => Promise<void>;
  onLoadJobsPage: (skip: number) => Promise<void>;
}

export function AdminStudioReportsTables({
  orders,
  jobs,
  onLoadOrdersPage,
  onLoadJobsPage,
}: AdminStudioReportsTablesProps) {
  const [view, setView] = useState<'orders' | 'jobs'>('orders');
  const [orderSkip, setOrderSkip] = useState(0);
  const [jobSkip, setJobSkip] = useState(0);

  const changeOrderPage = async (next: number) => {
    setOrderSkip(next);
    await onLoadOrdersPage(next);
  };

  const changeJobPage = async (next: number) => {
    setJobSkip(next);
    await onLoadJobsPage(next);
  };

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
                ? changeOrderPage(Math.max(0, orderSkip - 10))
                : changeJobPage(Math.max(0, jobSkip - 10))
            }
            style={adminTabBtn(false)}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={curSkip + 10 >= curTotal}
            onClick={() =>
              isOrders ? changeOrderPage(orderSkip + 10) : changeJobPage(jobSkip + 10)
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
