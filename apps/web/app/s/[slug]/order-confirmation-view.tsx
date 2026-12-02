'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CustomPaperSizeSummary, OrderRecord, PublicPaymentSettings } from '@snapprint/contracts';
import { fetchOrderDetails } from '../../../src/order-client';
import { CustomerPaymentCard } from './customer-payment-card';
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
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [refreshing, setRefreshing] = useState(false);

  const refreshOrder = useCallback(async () => {
    if (!slug || !sessionToken || !order.sessionId) return;
    setRefreshing(true);
    try {
      setOrder(await fetchOrderDetails(slug, order.sessionId, sessionToken, order.orderId));
    } catch {
      /* ignore transient poll failures */
    } finally {
      setRefreshing(false);
    }
  }, [slug, sessionToken, order.sessionId, order.orderId]);

  useEffect(() => {
    const isTerminal = order.status === 'completed' || order.status === 'cancelled';
    if (!slug || !sessionToken || isTerminal) return;
    const timer = setInterval(() => void refreshOrder(), 10000);
    return () => clearInterval(timer);
  }, [slug, sessionToken, order.status, refreshOrder]);

  const handlePaymentSuccess = useCallback(() => {
    setOrder((prev) => ({
      ...prev,
      paymentStatus: 'PAID',
      paidAmountMinor: prev.totalAmountMinor,
    }));
    void refreshOrder();
  }, [refreshOrder]);

  const canRefresh = Boolean(
    slug && sessionToken && order.status !== 'completed' && order.status !== 'cancelled'
  );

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
              <RefreshIcon size={12} />
              {refreshing ? 'Refreshing...' : 'Refresh Status'}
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
              onPaymentSuccess={handlePaymentSuccess}
            />
          </div>
        )}

        <OrderPrintDetailsSection
          items={order.items}
          totalAmountMinor={order.totalAmountMinor}
          customPaperSizes={customPaperSizes}
        />

        <div className="sf-confirm-pickup-note">
          <strong>Counter Pickup:</strong> Show this receipt at the shop counter. The operator will
          print and package your documents.
        </div>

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
