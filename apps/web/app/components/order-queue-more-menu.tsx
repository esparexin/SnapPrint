'use client';

import React, { useEffect, useRef, useState } from 'react';
import { OrderRecord, OrderStatus } from '@snapprint/contracts';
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
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onRetryPrint?: (order: OrderRecord) => void;
  onOpenCancelModal: () => void;
}

export function OrderQueueMoreMenu({
  order,
  updating,
  onStatusChange,
  onRetryPrint,
  onOpenCancelModal,
}: OrderQueueMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const canMarkReady = order.status === 'processing';
  const canRetry = order.status === 'processing' && Boolean(onRetryPrint);
  const canCancel = order.status !== 'completed' && order.status !== 'cancelled';

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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

  if (!canMarkReady && !canRetry && !canCancel) {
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

      {open && (
        <div role="menu" style={moreMenuDropdownStyle}>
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
      )}
    </div>
  );
}
