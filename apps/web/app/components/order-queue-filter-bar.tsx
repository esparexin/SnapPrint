'use client';

import React from 'react';
import { OrderQueueFilter } from '@snapprint/contracts';
import { SearchInput } from './search-input';

export type OrderQueueFilterTab = OrderQueueFilter | 'all';

interface OrderQueueFilterBarProps {
  statusFilter: OrderQueueFilterTab;
  onSelectStatus: (status: OrderQueueFilterTab) => void;
  searchTerm?: string;
  onSearchChange?: (value: string) => void;
}

const filterOptions: { id: OrderQueueFilterTab; label: string }[] = [
  { id: 'open', label: 'Active' },
  { id: 'processing', label: 'Printing' },
  { id: 'ready', label: 'Printed Files' },
  { id: 'completed', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All Orders' },
];

export function OrderQueueFilterBar({
  statusFilter,
  onSelectStatus,
  searchTerm,
  onSearchChange,
}: OrderQueueFilterBarProps) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '8px 12px',
        padding: '10px 16px',
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
      }}
    >
      <div className="portal-chip-strip" style={{ minWidth: 0, flex: '1 1 auto' }}>
        {filterOptions.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="portal-chip-btn"
            onClick={() => onSelectStatus(id)}
            style={{
              padding: '5px 12px',
              borderRadius: '16px',
              fontSize: '12px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              whiteSpace: 'nowrap',
              border: '1px solid',
              borderColor: statusFilter === id ? '#0284c7' : '#cbd5e1',
              backgroundColor: statusFilter === id ? '#e0f2fe' : '#ffffff',
              color: statusFilter === id ? '#0369a1' : '#475569',
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {onSearchChange && (
        <SearchInput
          id="operator-orders-search"
          ariaLabel="Search orders by order number, customer name, or file"
          placeholder="Search order, customer, file..."
          value={searchTerm ?? ''}
          onChange={onSearchChange}
        />
      )}
    </div>
  );
}
