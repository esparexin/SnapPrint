'use client';

import React from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderQueueEmptyState } from './order-queue-empty-state';
import { OrderQueueItem } from './order-queue-item';
import { orderTableStyles } from './order-queue-styles';

interface OrderFulfillmentListProps {
  orders: OrderRecord[];
  loading: boolean;
  error: string | null;
  successMessage?: string | null;
  updatingId: string | null;
  unavailableAssetIds?: Set<string>;
  onStatusChange: (
    orderId: string,
    newStatus: OrderStatus,
    confirmedHandover?: boolean,
    confirmUnpaidPrint?: boolean
  ) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onSyncPayment?: (orderId: string) => void;
  onRequestHandover: (order: OrderRecord) => void;
  onPreviewItem: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument: (orderId: string, assetId: string) => Promise<void>;
  onRetryPrint?: (order: OrderRecord) => void;
  onDismissError?: () => void;
  onDismissSuccess?: () => void;
}

export function OrderFulfillmentList({
  orders,
  loading,
  error,
  successMessage,
  updatingId,
  unavailableAssetIds,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onSyncPayment,
  onRequestHandover,
  onPreviewItem,
  onDeleteDocument,
  onRetryPrint,
  onDismissError,
  onDismissSuccess,
}: OrderFulfillmentListProps) {
  return (
    <div style={{ flex: 1 }}>
      {error && (
        <div
          role="alert"
          style={{
            ...orderTableStyles.bannerBase,
            margin: '12px 16px 0',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
          }}
        >
          <span>{error}</span>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              style={{ ...orderTableStyles.dismissBtn, color: '#b91c1c' }}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          style={{
            ...orderTableStyles.bannerBase,
            margin: '12px 16px 0',
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#15803d',
          }}
        >
          <span>{successMessage}</span>
          {onDismissSuccess && (
            <button
              type="button"
              onClick={onDismissSuccess}
              aria-label="Dismiss message"
              style={{ ...orderTableStyles.dismissBtn, color: '#15803d' }}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div
          style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '14px' }}
        >
          Loading incoming jobs...
        </div>
      ) : orders.length === 0 ? (
        <div style={{ padding: '14px 16px' }}>
          <OrderQueueEmptyState />
        </div>
      ) : (
        <div className="order-queue-scroll" style={orderTableStyles.tableResponsive}>
          <table className="order-queue-table" style={orderTableStyles.table}>
            <thead>
              <tr style={orderTableStyles.headerRow}>
                <th style={orderTableStyles.th}>Order & Date</th>
                <th style={orderTableStyles.th}>Documents & Specs</th>
                <th style={orderTableStyles.th}>Sheets & Total</th>
                <th style={orderTableStyles.th}>Status</th>
                <th style={{ ...orderTableStyles.th, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <OrderQueueItem
                  key={order.orderId}
                  order={order}
                  updating={updatingId === order.orderId}
                  unavailableAssetIds={unavailableAssetIds}
                  onStatusChange={onStatusChange}
                  onCollectPayment={onCollectPayment}
                  onRecordPayment={onRecordPayment}
                  onSyncPayment={onSyncPayment}
                  onRequestHandover={onRequestHandover}
                  onPreviewItem={onPreviewItem}
                  onDeleteDocument={onDeleteDocument}
                  onRetryPrint={onRetryPrint}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
