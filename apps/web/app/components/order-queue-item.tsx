'use client';

import React from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderQueueActions } from './order-queue-actions';
import { OrderQueueDocumentRow } from './order-queue-document-row';
import {
  formatOrderDateTime,
  orderItemStyles,
  orderTableStyles,
  paymentColors,
  statusColors,
} from './order-queue-styles';

interface OrderQueueItemProps {
  order: OrderRecord;
  updating: boolean;
  unavailableAssetIds?: Set<string>;
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onRequestHandover?: (order: OrderRecord) => void;
  onPreviewItem: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument?: (orderId: string, assetId: string) => Promise<void>;
  onRetryPrint?: (order: OrderRecord) => void;
}

export function OrderQueueItem({
  order,
  updating,
  unavailableAssetIds,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onRequestHandover,
  onPreviewItem,
  onDeleteDocument,
  onRetryPrint,
}: OrderQueueItemProps) {
  const paymentStatus = order.paymentStatus ?? 'UNPAID';
  const statusBadge = statusColors[order.status] || statusColors.submitted;
  const paymentBadge = paymentColors[paymentStatus] || paymentColors.UNPAID;
  const lastEvent = order.events?.length ? order.events[order.events.length - 1] : null;

  return (
    <tr style={orderTableStyles.row}>
      <td style={orderTableStyles.td}>
        <div style={orderItemStyles.orderNumber}>{order.orderNumber}</div>
        <div style={orderItemStyles.date}>{formatOrderDateTime(order.createdAt)}</div>
        {order.customerName && (
          <div style={orderItemStyles.customer}>
            {order.customerName} {order.customerPhone && `(${order.customerPhone})`}
          </div>
        )}
        {lastEvent && (
          <div style={orderItemStyles.lastEvent}>Last: {lastEvent.toStatus.toUpperCase()}</div>
        )}
      </td>

      <td style={{ ...orderTableStyles.td, minWidth: '240px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {order.items.map((item, idx) => (
            <OrderQueueDocumentRow
              key={item.assetId || idx}
              order={order}
              item={item}
              isUnavailable={unavailableAssetIds?.has(item.assetId)}
              onPreview={onPreviewItem}
              onDeleteDocument={onDeleteDocument}
            />
          ))}
        </div>
      </td>

      <td style={{ ...orderTableStyles.td, whiteSpace: 'nowrap' }}>
        <div style={orderItemStyles.total}>₹{(order.totalAmountMinor / 100).toFixed(2)}</div>
        <div style={orderItemStyles.sheets}>
          {order.totalSheets} {order.totalSheets === 1 ? 'sheet' : 'sheets'}
        </div>
        {(order.paidAmountMinor ?? 0) > 0 && paymentStatus !== 'PAID' && (
          <div style={orderItemStyles.paid}>
            (Paid: ₹{((order.paidAmountMinor ?? 0) / 100).toFixed(2)})
          </div>
        )}
      </td>

      <td style={orderTableStyles.td}>
        <div style={orderItemStyles.statusStack}>
          <span
            style={{
              ...orderItemStyles.badge,
              backgroundColor: paymentBadge.bg,
              color: paymentBadge.text,
            }}
          >
            {paymentStatus}
          </span>
          <span
            style={{
              ...orderItemStyles.badge,
              backgroundColor: statusBadge.bg,
              color: statusBadge.text,
            }}
          >
            {order.status.toUpperCase()}
          </span>
        </div>
      </td>

      <td style={{ ...orderTableStyles.td, textAlign: 'right' }}>
        <OrderQueueActions
          order={order}
          updating={updating}
          onStatusChange={onStatusChange}
          onCollectPayment={onCollectPayment}
          onRecordPayment={onRecordPayment}
          onRequestHandover={onRequestHandover}
          onRetryPrint={onRetryPrint}
        />
      </td>
    </tr>
  );
}
