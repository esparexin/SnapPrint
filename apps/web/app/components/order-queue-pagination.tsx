'use client';

import React from 'react';

export interface OrderQueuePaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  loading?: boolean;
  itemLabel?: string;
  onPageChange: (page: number) => void;
}

const navBtnStyle = (disabled: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '6px 14px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '12px',
  fontWeight: 600,
  color: '#334155',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
});

export function OrderQueuePagination({
  page,
  pageSize,
  totalCount,
  loading = false,
  itemLabel = 'orders',
  onPageChange,
}: OrderQueuePaginationProps) {
  if (totalCount === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalCount);
  const canPrev = !loading && page > 1;
  const canNext = !loading && page < totalPages;

  return (
    <nav
      aria-label={itemLabel === 'orders' ? 'Orders pagination' : `${itemLabel} pagination`}
      className="portal-orders-pagination"
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '8px',
        padding: '10px 16px',
        borderTop: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
      }}
    >
      <span style={{ fontSize: '12px', color: '#64748b' }}>
        Showing {start}–{end} of {totalCount} {itemLabel}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          style={navBtnStyle(!canPrev)}
        >
          Previous
        </button>
        <span style={{ fontSize: '12px', color: '#475569', fontWeight: 500 }}>
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          style={navBtnStyle(!canNext)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
