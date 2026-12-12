'use client';

import React from 'react';
import { OrderQueueFilter } from '@snapprint/contracts';

export type OrderQueueFilterTab = OrderQueueFilter | 'all';

interface OrderQueueFilterBarProps {
  statusFilter: OrderQueueFilterTab;
  onSelectStatus: (status: OrderQueueFilterTab) => void;
}

const filterOptions: { id: OrderQueueFilterTab; label: string }[] = [
  { id: 'open', label: 'Active' },
  { id: 'processing', label: 'Printing' },
  { id: 'ready', label: 'Printed Files' },
  { id: 'completed', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All Orders' },
];

export function OrderQueueFilterBar({ statusFilter, onSelectStatus }: OrderQueueFilterBarProps) {
  return (
    <div
      style={{
        display: 'flex',
        gap: '8px',
        padding: '10px 16px',
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
        overflowX: 'auto',
        flexWrap: 'wrap',
      }}
    >
      {filterOptions.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelectStatus(id)}
          style={{
            minHeight: '32px',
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
  );
}
