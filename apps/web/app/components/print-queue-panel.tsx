'use client';

import React from 'react';
import { StudioPrintJobsFilter } from '@snapprint/contracts';
import { usePrintQueue } from '../hooks/use-print-queue';
import { OrderQueuePagination } from './order-queue-pagination';
import { PrintQueueRow } from './print-queue-row';
import { SearchInput } from './search-input';

interface PrintQueuePanelProps {
  studioId: string;
  live: boolean;
}

const FILTERS: { id: StudioPrintJobsFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'pending', label: 'Queued' },
  { id: 'processing', label: 'Printing' },
  { id: 'failed', label: 'Failed' },
  { id: 'completed', label: 'Printed' },
  { id: 'all', label: 'All Jobs' },
];

export function PrintQueuePanel({ studioId, live }: PrintQueuePanelProps) {
  const q = usePrintQueue(studioId, live);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          padding: '10px 16px',
          borderBottom: '1px solid #e2e8f0',
          backgroundColor: '#f8fafc',
          flexWrap: 'wrap',
        }}
      >
        <div className="portal-chip-strip" style={{ minWidth: 0, flex: '1 1 auto' }}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="portal-chip-btn"
              onClick={() => q.setFilter(f.id)}
              style={{
                padding: '5px 12px',
                borderRadius: '16px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid',
                borderColor: q.filter === f.id ? '#0284c7' : '#cbd5e1',
                backgroundColor: q.filter === f.id ? '#e0f2fe' : '#ffffff',
                color: q.filter === f.id ? '#0369a1' : '#475569',
                cursor: 'pointer',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <SearchInput
            id="operator-print-queue-search"
            ariaLabel="Search print jobs by order number, customer, file, or printer"
            placeholder="Search order, file, printer..."
            value={q.searchTerm}
            onChange={q.setSearchTerm}
          />
          <span style={{ fontSize: '12px', color: '#64748b' }}>{q.totalCount} jobs</span>
        </div>
      </div>
      {q.error && (
        <div
          role="alert"
          style={{
            margin: '12px 16px 0',
            padding: '10px 12px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '8px',
            color: '#b91c1c',
            fontSize: '13px',
          }}
        >
          {q.error}
        </div>
      )}
      {q.loading ? (
        <div
          style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b', fontSize: '14px' }}
        >
          Loading print queue...
        </div>
      ) : q.jobs.length === 0 ? (
        <div
          style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b', fontSize: '14px' }}
        >
          No print jobs match this filter.
        </div>
      ) : (
        <div className="print-queue-scroll" style={{ overflowX: 'auto' }}>
          <table
            className="print-queue-table"
            style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}
          >
            <thead>
              <tr
                style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}
              >
                <th style={{ padding: '10px 16px' }}>Order</th>
                <th style={{ padding: '10px 12px' }}>Document &amp; Specs</th>
                <th style={{ padding: '10px 12px' }}>Printer</th>
                <th style={{ padding: '10px 12px' }}>Status</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {q.jobs.map((job) => (
                <PrintQueueRow
                  key={job.jobId}
                  job={job}
                  busy={q.busyJobId === job.jobId}
                  onRequeue={q.handleRequeue}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <OrderQueuePagination
        page={q.page}
        pageSize={q.pageSize}
        totalCount={q.totalCount}
        loading={q.loading}
        itemLabel="jobs"
        onPageChange={q.setPage}
      />
    </div>
  );
}
