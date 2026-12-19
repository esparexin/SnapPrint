'use client';

import React from 'react';
import { orderTableStyles } from './order-queue-styles';

interface OrderFulfillmentHeaderProps {
  studioName: string;
  orderCount: number;
  loading: boolean;
  activeTab?: 'orders' | 'print_queue';
  isLiveConnected?: boolean;
  soundMuted?: boolean;
  onSelectTab?: (tab: 'orders' | 'print_queue') => void;
  onToggleSound?: () => void;
  onRefresh: () => void;
  onClose?: () => void;
}

export function OrderFulfillmentHeader({
  studioName,
  orderCount,
  loading,
  activeTab = 'orders',
  isLiveConnected = false,
  soundMuted = false,
  onSelectTab,
  onToggleSound,
  onRefresh,
  onClose,
}: OrderFulfillmentHeaderProps) {
  const pillStyle = (selected: boolean) => ({
    padding: '6px 12px',
    borderRadius: '6px',
    fontSize: '0.8125rem',
    fontWeight: 600,
    border: '1px solid',
    borderColor: selected ? '#0284c7' : '#cbd5e1',
    backgroundColor: selected ? '#e0f2fe' : '#ffffff',
    color: selected ? '#0369a1' : '#334155',
    cursor: 'pointer',
  });

  const liveBadgeStyle = {
    padding: '2px 8px',
    borderRadius: '9999px',
    fontSize: '11px',
    fontWeight: 700,
    backgroundColor: isLiveConnected ? '#f0fdf4' : '#f1f5f9',
    color: isLiveConnected ? '#15803d' : '#64748b',
    border: `1px solid ${isLiveConnected ? '#bbf7d0' : '#cbd5e1'}`,
  };

  return (
    <div
      style={{
        padding: '12px 16px',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '8px',
      }}
    >
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h2
            id="order-fulfillment-title"
            style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: '#0f172a' }}
          >
            Orders &amp; Print Queue
          </h2>
          <span style={liveBadgeStyle}>{isLiveConnected ? 'Live' : 'Polling'}</span>
        </div>
        <div style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: '2px' }}>
          {studioName} · {orderCount} Active Orders
        </div>
      </div>

      <div style={orderTableStyles.headerActionsWrap}>
        {onSelectTab && (
          <>
            <button
              type="button"
              className="portal-chip-btn"
              onClick={() => onSelectTab('orders')}
              style={pillStyle(activeTab === 'orders')}
            >
              Orders
            </button>
            <button
              type="button"
              className="portal-chip-btn"
              onClick={() => onSelectTab('print_queue')}
              style={pillStyle(activeTab === 'print_queue')}
            >
              Print Queue
            </button>
          </>
        )}
        {onToggleSound && (
          <button
            type="button"
            className="portal-chip-btn"
            onClick={onToggleSound}
            aria-pressed={!soundMuted}
            style={{
              padding: '6px 12px',
              backgroundColor: soundMuted ? '#f8fafc' : '#f0fdf4',
              border: '1px solid',
              borderColor: soundMuted ? '#cbd5e1' : '#86efac',
              borderRadius: '6px',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: soundMuted ? '#475569' : '#166534',
              cursor: 'pointer',
            }}
          >
            {soundMuted ? 'Sound: Muted' : 'Sound: ON'}
          </button>
        )}
        <button
          type="button"
          className="portal-chip-btn"
          onClick={onRefresh}
          disabled={loading}
          style={{
            padding: '6px 12px',
            backgroundColor: '#f1f5f9',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: '#334155',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          Refresh
        </button>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close" className="dialog-close-btn">
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
