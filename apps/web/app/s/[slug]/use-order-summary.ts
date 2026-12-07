'use client';

import { useEffect, useState } from 'react';
import {
  DocumentPrintConfig,
  OrderRecord,
  QuoteResponse,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { requestPrintQuote, submitPrintOrder } from '../../../src/order-client';
import { getPageSelectionValidationError } from './document-print-workflow-helpers';
import { mapOrderSubmitError } from './order-summary-styles';

interface UseOrderSummaryOptions {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  pageCounts?: Record<string, number>;
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
}

const activeOrderSubmissions = new Set<string>();
export function useOrderSummary({
  slug,
  sessionId,
  token,
  configs,
  pageCounts,
  onOrderSubmitted,
}: UseOrderSummaryOptions) {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [sliderResetKey, setSliderResetKey] = useState(0);
  const [focusPhoneSignal, setFocusPhoneSignal] = useState(0);
  const [layoutSelection, setLayoutSelection] = useState<{
    configHash: string;
    layout: SmartPaperLayout;
  } | null>(null);

  const configHash = JSON.stringify(configs);
  const pageCountsHash = JSON.stringify(pageCounts ?? {});
  const smartPaperLayout =
    layoutSelection?.configHash === configHash ? layoutSelection.layout : undefined;
  const layoutHash = JSON.stringify(smartPaperLayout ?? null);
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
        const nextQuote = await requestPrintQuote(
          slug,
          sessionId,
          token,
          configs,
          controller.signal,
          smartPaperLayout
        );
        if (mounted) setQuote(nextQuote);
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (mounted) {
          setQuote(null);
          setError(cause instanceof Error ? cause.message : 'Failed to calculate quote');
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
  }, [slug, sessionId, token, configHash, pageCountsHash, layoutHash]);
  const applySmartPaperLayout = (layout: SmartPaperLayout) =>
    setLayoutSelection({ configHash, layout });
  const clearSmartPaperLayout = () => setLayoutSelection(null);
  async function submitOrder(method: 'cash' | 'online' = 'cash') {
    const lockKey = `${slug}:${sessionId}`;
    if (configs.length === 0 || submitting || activeOrderSubmissions.has(lockKey)) return;
    if (customerPhone.length > 0 && customerPhone.length < 10) {
      setSliderResetKey((key) => key + 1);
      setFocusPhoneSignal((signal) => signal + 1);
      setError('Please enter a 10-digit mobile number or leave it blank.');
      return;
    }

    activeOrderSubmissions.add(lockKey);
    setSubmitting(true);
    setError(null);
    try {
      const order = await submitPrintOrder(slug, sessionId, token, {
        idempotencyKey: `idem_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        items: configs,
        ...(smartPaperLayout ? { smartPaperLayout } : {}),
      });
      onOrderSubmitted(order, method);
    } catch (cause) {
      setError(mapOrderSubmitError(cause, slug));
      setSliderResetKey((key) => key + 1);
    } finally {
      activeOrderSubmissions.delete(lockKey);
      setSubmitting(false);
    }
  }

  return {
    quote,
    loadingQuote,
    submitting,
    error,
    setError,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    sliderResetKey,
    focusPhoneSignal,
    smartPaperLayout,
    applySmartPaperLayout,
    clearSmartPaperLayout,
    submitOrder,
  };
}
