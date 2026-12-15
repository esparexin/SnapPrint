'use client';

import React, { useCallback, useEffect } from 'react';
import { isTerminalOrderStatus } from '@snapprint/domain';
import { CustomPaperSizeSummary, OrderRecord, PublicPaymentSettings } from '@snapprint/contracts';
import { customerOrderRequest } from '../../../src/customer-requests';
import { storeCustomerActiveOrder } from '../../../src/customer-client';
import { browserRequests } from '../../../src/request-store';
import { useServerRequest } from '../../hooks/use-server-request';
import { CustomerPaymentCard } from './customer-payment-card';
import { DirectPrintProgress } from './direct-print-progress';
import { getOrderStatusLabel } from './order-confirmation-styles';
import { OrderPrintDetailsSection } from './order-print-details-section';
import { CheckCircleIcon, RefreshIcon } from './storefront-icons';

interface OrderConfirmationViewProps {
  order: OrderRecord;
  studioName: string;
  slug?: string;
  sessionToken?: string;
  payment?: PublicPaymentSettings;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  initialPaymentMethod?: 'cash' | 'online';
  onNewOrder: () => void;
}

export function OrderConfirmationView({
  order: initialOrder,
  studioName,
  slug,
  sessionToken,
  payment,
  customPaperSizes,
  initialPaymentMethod,
  onNewOrder,
}: OrderConfirmationViewProps) {
  const request = customerOrderRequest(
    slug ?? '',
    initialOrder.sessionId,
    sessionToken ?? '',
    initialOrder.orderId
  );
  const enabled = Boolean(slug && sessionToken && initialOrder.sessionId);
  const pollMs = useCallback(
    (latest?: OrderRecord) => {
      const order = latest ?? initialOrder;
      if (isTerminalOrderStatus(order.status)) return undefined;
      return order.paymentStatus === 'PAID' && order.status !== 'ready' ? 4_000 : 10_000;
    },
    [initialOrder]
  );
  const query = useServerRequest(enabled ? request.key : null, request.load, {
    staleMs: 10_000,
    pollMs,
  });
  const order = query.data ?? initialOrder;
  const canRefresh = enabled && !isTerminalOrderStatus(order.status);
  const refreshing = query.fetching;
  const refreshOrder = () => void query.refresh().catch(() => {});

  useEffect(() => {
    if (slug && query.data) storeCustomerActiveOrder(slug, query.data);
  }, [slug, query.data]);

  return (
    <>
      <div className="sf-confirm-card">
        <div className="sf-confirm-header">
          <div className="sf-confirm-icon">
            <CheckCircleIcon size={20} />
          </div>
          <h2 className="sf-confirm-title">Print Job Submitted Successfully!</h2>
          <p className="sf-confirm-subtitle">
            Your documents have been received by <strong>{studioName}</strong>.
          </p>
        </div>

        <div className="sf-confirm-order-strip">
          <div className="sf-confirm-order-label">Your Order Number</div>
          <div className="sf-confirm-order-number">{order.orderNumber}</div>
          <div className="sf-confirm-order-status">
            Status: <strong>{getOrderStatusLabel(order.status)}</strong>
          </div>
          {order.status === 'processing' && (
            <div className="sf-confirm-spooler-note">Active at physical print spooler...</div>
          )}
          {canRefresh && (
            <button
              type="button"
              onClick={refreshOrder}
              disabled={refreshing}
              className="sf-confirm-refresh-btn"
              style={{ cursor: refreshing ? 'wait' : 'pointer' }}
            >
              <RefreshIcon size={12} /> {refreshing ? 'Refreshing...' : 'Refresh Status'}
            </button>
          )}
        </div>

        {slug && (
          <div className="sf-confirm-payment-wrap">
            <CustomerPaymentCard
              order={order}
              slug={slug}
              sessionToken={sessionToken}
              payment={payment}
              studioName={studioName}
              initialPaymentMethod={initialPaymentMethod}
              onPaymentSuccess={() => browserRequests.invalidate(request.key)}
            />
          </div>
        )}

        <OrderPrintDetailsSection
          items={order.items}
          totalAmountMinor={order.totalAmountMinor}
          pricingBreakdown={order.pricingBreakdown}
          customPaperSizes={customPaperSizes}
        />

        <DirectPrintProgress order={order} />

        <button type="button" onClick={onNewOrder} className="sf-confirm-cta-desktop">
          Print Another Document
        </button>
      </div>

      <div className="sf-sticky-bar sf-sticky-bar--mobile-only">
        <div className="sf-sticky-inner">
          <button
            type="button"
            onClick={onNewOrder}
            className="sf-sticky-btn sf-confirm-cta-mobile"
          >
            Print Another Document
          </button>
        </div>
      </div>
    </>
  );
}
