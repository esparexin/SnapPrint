'use client';

import React from 'react';

export interface AdminTablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemLabel?: string;
  disabled?: boolean;
  onPageChange: (page: number) => void;
}

export function AdminTablePagination({
  currentPage,
  totalPages,
  totalItems,
  itemLabel = 'total',
  disabled = false,
  onPageChange,
}: AdminTablePaginationProps) {
  if (totalPages <= 1 && totalItems === 0) return null;
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Table pagination" className="admin-pagination">
      <span className="admin-pagination-info">
        Page {currentPage} of {totalPages} ({totalItems} {itemLabel})
      </span>
      <div className="admin-pagination-actions">
        <button
          type="button"
          disabled={disabled || currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          className="admin-btn admin-btn--sm admin-btn--secondary"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={disabled || currentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          className="admin-btn admin-btn--sm admin-btn--secondary"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
