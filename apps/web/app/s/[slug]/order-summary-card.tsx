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
import { requestPrintQuote, submitPrintOrder } from '../../../src/order-client';
import { getPageSelectionValidationError } from './document-print-workflow-helpers';
import { OrderCustomerForm } from './order-customer-form';
import { OrderItemsBreakdown } from './order-items-breakdown';
import { OrderStickyCtaBar } from './order-sticky-cta-bar';
import {
  fallbackPaymentSettings,
  mapOrderSubmitError,
  orderSummaryStyles as s,
} from './order-summary-styles';

interface OrderSummaryCardProps {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
  isAcceptingOrders?: boolean;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  payment?: PublicPaymentSettings;
  pageCounts?: Record<string, number>;
}

const activeOrderSubmissions = new Set<string>();

export function OrderSummaryCard({
  slug,
  sessionId,
  token,
  configs,
  onOrderSubmitted,
  isAcceptingOrders = true,
  customPaperSizes,
  payment,
  pageCounts,
}: OrderSummaryCardProps) {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [sliderResetKey, setSliderResetKey] = useState(0);
  const [focusPhoneSignal, setFocusPhoneSignal] = useState(0);

  const enableOnline = resolveCustomerPaymentMethods(payment ?? fallbackPaymentSettings).includes(
    'razorpay'
  );
  const configHash = JSON.stringify(configs);
  const pageCountsHash = JSON.stringify(pageCounts ?? {});

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    if (configs.length === 0 || !sessionId || !token) {
      setQuote(null);
      setError(null);
      setLoadingQuote(false);
      return;
    }
    const pageError = getPageSelectionValidationError(configs, pageCounts);
    if (pageError) {
      setQuote(null);
      setLoadingQuote(false);
      setError(pageError);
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
  }, [slug, sessionId, token, configHash, pageCountsHash]);

  async function handleSubmitOrder(method: 'cash' | 'online' = 'cash') {
    const lockKey = `${slug}:${sessionId}`;
    if (configs.length === 0 || submitting || activeOrderSubmissions.has(lockKey)) return;
    if (customerPhone.length > 0 && customerPhone.length < 10) {
      setSliderResetKey((k) => k + 1);
      setFocusPhoneSignal((n) => n + 1);
      setError('Please enter a 10-digit mobile number or leave it blank.');
      return;
    }

    activeOrderSubmissions.add(lockKey);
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
      setError(mapOrderSubmitError(err, slug));
      setSliderResetKey((k) => k + 1);
    } finally {
      activeOrderSubmissions.delete(lockKey);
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
              <span style={s.totalLabel}>Total Bill</span>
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
        focusPhoneSignal={focusPhoneSignal}
        onChangeName={setCustomerName}
        onChangePhone={setCustomerPhone}
      />
      <OrderStickyCtaBar
        quote={quote}
        loadingQuote={loadingQuote}
        submitting={submitting}
        isAcceptingOrders={isAcceptingOrders}
        enableOnline={enableOnline}
        sliderResetKey={sliderResetKey}
        onSubmit={handleSubmitOrder}
      />
    </div>
  );
}
