'use client';

import React from 'react';

export interface AdminTablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function AdminTablePagination({
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
}: AdminTablePaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.75rem 1.25rem',
        borderTop: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
      }}
    >
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        style={{
          padding: '0.35rem 0.75rem',
          borderRadius: '0.375rem',
          border: '1px solid #cbd5e1',
          backgroundColor: '#ffffff',
          fontSize: '0.8125rem',
          color: '#334155',
          cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
          opacity: currentPage <= 1 ? 0.5 : 1,
        }}
      >
        Previous
      </button>
      <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
        Page {currentPage} of {totalPages} ({totalItems} total)
      </span>
      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        style={{
          padding: '0.35rem 0.75rem',
          borderRadius: '0.375rem',
          border: '1px solid #cbd5e1',
          backgroundColor: '#ffffff',
          fontSize: '0.8125rem',
          color: '#334155',
          cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
          opacity: currentPage >= totalPages ? 0.5 : 1,
        }}
      >
        Next
      </button>
    </div>
  );
}
