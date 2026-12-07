'use client';

import React from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderQueueActions } from './order-queue-actions';
import { OrderQueueDocumentRow } from './order-queue-document-row';
import { SmartPaperOrderSummary } from './smart-paper-order-summary';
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
  operatorRole?: string;
  paymentPolicy?: 'payment_required' | 'pay_at_counter';
  onStatusChange: (
    orderId: string,
    newStatus: OrderStatus,
    confirmedHandover?: boolean,
    confirmUnpaidPrint?: boolean
  ) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onSyncPayment?: (orderId: string) => void;
  onRequestHandover?: (order: OrderRecord) => void;
  onPreviewItem: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument?: (orderId: string, assetId: string) => Promise<void>;
  onRetryPrint?: (order: OrderRecord) => void;
}

export function OrderQueueItem({
  order,
  updating,
  unavailableAssetIds,
  operatorRole,
  paymentPolicy,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onSyncPayment,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={orderItemStyles.orderNumber}>{order.orderNumber}</span>
          {order.customerName && (
            <span style={orderItemStyles.customer}>· {order.customerName}</span>
          )}
        </div>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}
          title={lastEvent ? `Last event: ${lastEvent.toStatus.toUpperCase()}` : undefined}
        >
          <span style={orderItemStyles.date}>{formatOrderDateTime(order.createdAt)}</span>
          {order.customerPhone && (
            <span style={{ fontSize: '11px', color: '#64748b' }}>({order.customerPhone})</span>
          )}
        </div>
      </td>

      <td style={{ ...orderTableStyles.td, minWidth: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {order.items.map((item, idx) => (
            <OrderQueueDocumentRow
              key={item.assetId || idx}
              order={order}
              item={item}
              isUnavailable={unavailableAssetIds?.has(item.assetId)}
              onPreview={onPreviewItem}
            />
          ))}
          <SmartPaperOrderSummary order={order} />
        </div>
      </td>

      <td style={{ ...orderTableStyles.td, whiteSpace: 'nowrap' }}>
        <div style={orderItemStyles.total}>₹{(order.totalAmountMinor / 100).toFixed(2)}</div>
        <div style={orderItemStyles.sheets}>
          {order.totalSheets} {order.totalSheets === 1 ? 'sheet' : 'sheets'}
          {(order.paidAmountMinor ?? 0) > 0 && paymentStatus !== 'PAID' && (
            <span style={orderItemStyles.paid}>
              {' '}
              · Paid: ₹{((order.paidAmountMinor ?? 0) / 100).toFixed(2)}
            </span>
          )}
        </div>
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

      <td style={{ ...orderTableStyles.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
        <OrderQueueActions
          order={order}
          updating={updating}
          unavailableAssetIds={unavailableAssetIds}
          operatorRole={operatorRole}
          paymentPolicy={paymentPolicy}
          onStatusChange={onStatusChange}
          onCollectPayment={onCollectPayment}
          onRecordPayment={onRecordPayment}
          onSyncPayment={onSyncPayment}
          onRequestHandover={onRequestHandover}
          onRetryPrint={onRetryPrint}
          onPreviewItem={onPreviewItem}
          onDeleteDocument={onDeleteDocument}
        />
      </td>
    </tr>
  );
}
