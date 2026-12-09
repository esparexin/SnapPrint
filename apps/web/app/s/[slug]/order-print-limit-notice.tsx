'use client';

import React from 'react';
import { formatOrderPrintLimitMessage } from '@snapprint/domain';

interface OrderPrintLimitNoticeProps {
  limit: number;
  contactPhone?: string;
  onContinue: () => void;
}

export function OrderPrintLimitNotice({
  limit,
  contactPhone,
  onContinue,
}: OrderPrintLimitNoticeProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        marginTop: '10px',
        padding: '10px 12px',
        backgroundColor: '#fffbeb',
        border: '1px solid #fde68a',
        borderRadius: '8px',
        color: '#92400e',
        fontSize: '12.5px',
        lineHeight: 1.45,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div>{formatOrderPrintLimitMessage(limit, contactPhone)}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={onContinue}
          style={{
            minHeight: '36px',
            padding: '6px 14px',
            backgroundColor: '#ffffff',
            border: '1px solid #d97706',
            borderRadius: '6px',
            color: '#92400e',
            fontWeight: 600,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
