'use client';

import React from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { formatCurrencyMinor } from '@snapprint/domain';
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
  retentionNowMs?: number;
  onStatusChange: (orderId: string, newStatus: OrderStatus, confirmedHandover?: boolean) => void;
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
  retentionNowMs,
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
        <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '4px 5px' }}>
          <span style={orderItemStyles.orderNumber}>{order.orderNumber}</span>
          {order.customerName && (
            <span style={{ ...orderItemStyles.customer, overflowWrap: 'anywhere' }}>
              · {order.customerName}
            </span>
          )}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '2px 5px',
            marginTop: '2px',
          }}
          title={lastEvent ? `Last event: ${lastEvent.toStatus.toUpperCase()}` : undefined}
        >
          <span style={orderItemStyles.date}>{formatOrderDateTime(order.createdAt)}</span>
          {order.customerPhone && (
            <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
              ({order.customerPhone})
            </span>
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
              retentionNowMs={retentionNowMs}
              onPreview={onPreviewItem}
            />
          ))}
          <SmartPaperOrderSummary order={order} />
        </div>
      </td>

      <td style={orderTableStyles.td}>
        <div style={orderItemStyles.total}>{formatCurrencyMinor(order.totalAmountMinor)}</div>
        <div style={orderItemStyles.sheets}>
          {order.totalSheets} {order.totalSheets === 1 ? 'sheet' : 'sheets'}
          {(order.paidAmountMinor ?? 0) > 0 && paymentStatus !== 'PAID' && (
            <span style={orderItemStyles.paid}>
              {' '}
              · Paid: {formatCurrencyMinor(order.paidAmountMinor ?? 0)}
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
          retentionNowMs={retentionNowMs}
          onStatusChange={onStatusChange}
          onCollectPayment={onCollectPayment}
          onRecordPayment={onRecordPayment}
          onRequestHandover={onRequestHandover}
          onRetryPrint={onRetryPrint}
          onPreviewItem={onPreviewItem}
          onDeleteDocument={onDeleteDocument}
        />
      </td>
    </tr>
  );
}
