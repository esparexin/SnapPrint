'use client';

import React, { useEffect, useRef, useState } from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderDocumentMenuItems } from './order-document-menu-items';
import { CancelIcon, CheckIcon, MoreVerticalIcon, RetryIcon } from './order-queue-icons';
import {
  moreMenuContainerStyle,
  moreMenuDropdownStyle,
  moreMenuItemStyle,
  moreMenuTriggerBtnStyle,
} from './order-queue-menu-styles';

interface OrderQueueMoreMenuProps {
  order: OrderRecord;
  updating: boolean;
  unavailableAssetIds?: Set<string>;
  retentionNowMs?: number;
  allowRetryPrint?: boolean;
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onRetryPrint?: (order: OrderRecord) => void;
  onPreviewItem?: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  canPurgeDocument?: boolean;
  onRequestPurge?: (item: QuoteItemBreakdown) => void;
  onOpenCancelModal: () => void;
}

export function OrderQueueMoreMenu({
  order,
  updating,
  unavailableAssetIds,
  retentionNowMs,
  allowRetryPrint = true,
  onStatusChange,
  onRetryPrint,
  onPreviewItem,
  canPurgeDocument = false,
  onRequestPurge,
  onOpenCancelModal,
}: OrderQueueMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const canMarkReady = order.status === 'processing';
  const canRetry = order.status === 'processing' && Boolean(onRetryPrint) && allowRetryPrint;
  const canCancel = order.status !== 'completed' && order.status !== 'cancelled';
  const hasDocItems = order.items.length > 0 && Boolean(onPreviewItem);
  const hasOrderActions = canMarkReady || canRetry || canCancel;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [open]);

  if (!hasOrderActions && !hasDocItems) {
    return null;
  }

  return (
    <div ref={containerRef} style={moreMenuContainerStyle}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={updating}
        title="More options"
        aria-label="More options"
        aria-expanded={open}
        aria-haspopup="menu"
        style={moreMenuTriggerBtnStyle(open, updating)}
      >
        <MoreVerticalIcon size={14} />
      </button>

      <div role="menu" style={{ ...moreMenuDropdownStyle, display: open ? 'flex' : 'none' }}>
        <OrderDocumentMenuItems
          order={order}
          unavailableAssetIds={unavailableAssetIds}
          retentionNowMs={retentionNowMs}
          onPreviewItem={onPreviewItem}
          canPurgeDocument={canPurgeDocument}
          onRequestPurge={(item) => onRequestPurge?.(item)}
          onCloseMenu={() => setOpen(false)}
        />

        {hasDocItems && hasOrderActions && (
          <div style={{ height: '1px', backgroundColor: '#f1f5f9', margin: '2px 4px' }} />
        )}

        {canMarkReady && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onStatusChange(order.orderId, 'ready');
            }}
            style={moreMenuItemStyle('#b45309')}
          >
            <CheckIcon size={12} />
            Mark as Ready
          </button>
        )}

        {canRetry && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onRetryPrint?.(order);
            }}
            style={moreMenuItemStyle('#0369a1')}
          >
            <RetryIcon size={12} />
            Retry Print
          </button>
        )}

        {canCancel && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenCancelModal();
            }}
            style={moreMenuItemStyle('#b91c1c')}
          >
            <CancelIcon size={11} />
            Cancel Order
          </button>
        )}
      </div>
    </div>
  );
}
