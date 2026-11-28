'use client';

import React, { useEffect, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  OrderRecord,
  PublicPaymentSettings,
  QuoteResponse,
} from '@snapprint/contracts';
import { resolveCustomerPaymentMethods } from '@snapprint/domain';
import { clearStoredCustomerSession } from '../../../src/customer-client';
import { OrderApiError, requestPrintQuote, submitPrintOrder } from '../../../src/order-client';
import { hasInvalidPageSelection } from './document-print-workflow-helpers';
import { OrderCustomerForm } from './order-customer-form';
import { OrderItemsBreakdown } from './order-items-breakdown';
import { OrderStickyCtaBar } from './order-sticky-cta-bar';
import { orderSummaryStyles as s } from './order-summary-styles';

interface OrderSummaryCardProps {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
  isAcceptingOrders?: boolean;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  payment?: PublicPaymentSettings;
}

export function OrderSummaryCard({
  slug,
  sessionId,
  token,
  configs,
  onOrderSubmitted,
  isAcceptingOrders = true,
  customPaperSizes,
  payment,
}: OrderSummaryCardProps) {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const fallbackSettings = {
    enableCounterPayment: true,
    enableOnlinePayment: false,
    isRazorpayConfirmed: false,
  };
  const methods = resolveCustomerPaymentMethods(payment ?? fallbackSettings);
  const enableOnline = methods.includes('razorpay');
  const configHash = JSON.stringify(configs);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    if (configs.length === 0) {
      setQuote(null);
      setError(null);
      setLoadingQuote(false);
      return;
    }
    if (hasInvalidPageSelection(configs)) {
      setQuote(null);
      setLoadingQuote(false);
      setError('Please enter a valid page selection (e.g. all or 1-5).');
      return;
    }

    async function loadQuote() {
      setLoadingQuote(true);
      setError(null);
      try {
        const q = await requestPrintQuote(slug, sessionId, token, configs, controller.signal);
        if (mounted) setQuote(q);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (mounted) {
          setQuote(null);
          setError(err instanceof Error ? err.message : 'Failed to calculate quote');
        }
      } finally {
        if (mounted && !controller.signal.aborted) setLoadingQuote(false);
      }
    }

    const timer = setTimeout(loadQuote, 250);
    return () => {
      mounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [slug, sessionId, token, configHash]);

  async function handleSubmitOrder(method: 'cash' | 'online' = 'cash') {
    if (
      configs.length === 0 ||
      submitting ||
      (customerPhone.length > 0 && customerPhone.length < 10)
    ) {
      return;
    }
    setSubmitting(true);
    setError(null);
    const idempotencyKey = `idem_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    try {
      const order = await submitPrintOrder(slug, sessionId, token, {
        idempotencyKey,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        items: configs,
      });
      onOrderSubmitted(order, method);
    } catch (err) {
      if (err instanceof OrderApiError) {
        if (
          err.code === 'SESSION_MISMATCH' ||
          err.code === 'INVALID_SESSION_TOKEN' ||
          err.code === 'TENANT_MISMATCH'
        ) {
          clearStoredCustomerSession(slug);
          setError('Your session expired. Please refresh the page to start a fresh session.');
        } else if (err.code === 'AGENT_OFFLINE' || err.code === 'NO_ACTIVE_PRINTER') {
          setError(
            'This shop is currently unable to accept new print orders because printing hardware is offline. Please try again shortly.'
          );
        } else if (err.code === 'SUBSCRIPTION_EXPIRED') {
          setError(
            'This shop is currently unable to accept new print orders because the subscription has expired. Please contact the shop owner.'
          );
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Order submission failed');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (configs.length === 0) return null;

  return (
    <div className="sf-order-card">
      <div style={s.header}>
        <h3 style={s.title}>Print Order</h3>
        {loadingQuote && <span style={s.recalculating}>Recalculating...</span>}
      </div>

      {error && (
        <div role="alert" style={s.errorBox}>
          {error}
        </div>
      )}

      {quote && (
        <div>
          <OrderItemsBreakdown items={quote.items} customPaperSizes={customPaperSizes} />
          <div style={s.totalRow}>
            <div>
              <span style={s.totalLabel}>Total Estimated Amount</span>
              <div style={s.totalSheets}>
                {quote.totalSheets} total printed {quote.totalSheets === 1 ? 'sheet' : 'sheets'}
              </div>
            </div>
            <div style={s.totalAmount}>₹{(quote.totalAmountMinor / 100).toFixed(2)}</div>
          </div>
        </div>
      )}

      <OrderCustomerForm
        customerName={customerName}
        customerPhone={customerPhone}
        onChangeName={setCustomerName}
        onChangePhone={setCustomerPhone}
      />

      <OrderStickyCtaBar
        quote={quote}
        loadingQuote={loadingQuote}
        submitting={submitting}
        isAcceptingOrders={isAcceptingOrders}
        enableOnline={enableOnline}
        onSubmit={handleSubmitOrder}
      />
    </div>
  );
}
