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
        padding: '0.625rem 1.25rem',
        borderTop: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
        gap: '0.5rem',
        flexWrap: 'wrap',
      }}
    >
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        className="admin-btn admin-btn--sm admin-btn--secondary"
      >
        Previous
      </button>
      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
        Page {currentPage} of {totalPages} ({totalItems} total)
      </span>
      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        className="admin-btn admin-btn--sm admin-btn--secondary"
      >
        Next
      </button>
    </div>
  );
}
