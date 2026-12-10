'use client';

import { useEffect, useState } from 'react';
import {
  DocumentPrintConfig,
  OrderRecord,
  QuoteResponse,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { requestPrintQuote, submitPrintOrder } from '../../../src/order-client';
import {
  buildDraftOrderSubmission,
  clearStoredDraftState,
  getDraftCustomerInfo,
  updateDraftCustomerField,
} from '../../../src/storefront-draft-storage';
import { getPageSelectionValidationError } from './document-print-workflow-helpers';
import { mapOrderSubmitError } from './order-summary-styles';

interface UseOrderSummaryOptions {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  pageCounts?: Record<string, number>;
  smartPaperLayout?: SmartPaperLayout;
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
}

const activeOrderSubmissions = new Set<string>();

export function useOrderSummary(opts: UseOrderSummaryOptions) {
  const { slug, sessionId, token, configs, pageCounts, smartPaperLayout, onOrderSubmitted } = opts;
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerInfo, setCustomerInfo] = useState(() => getDraftCustomerInfo(slug, sessionId));
  const [sliderResetKey, setSliderResetKey] = useState(0);
  const [focusPhoneSignal, setFocusPhoneSignal] = useState(0);
  const configHash = JSON.stringify(configs);
  const pageCountsHash = JSON.stringify(pageCounts ?? {});
  const layoutHash = JSON.stringify(smartPaperLayout ?? null);

  useEffect(() => setCustomerInfo(getDraftCustomerInfo(slug, sessionId)), [slug, sessionId]);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    if (configs.length === 0 || !sessionId || !token) {
      return setQuote(null), setError(null), setLoadingQuote(false);
    }
    const pageError = getPageSelectionValidationError(configs, pageCounts);
    if (pageError) {
      return setQuote(null), setLoadingQuote(false), setError(pageError);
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

  async function submitOrder(
    method: 'cash' | 'online' = 'cash',
    limitGuard?: { isOverLimit: boolean; reopenNotice: () => void }
  ) {
    const lockKey = `${slug}:${sessionId}`;
    if (configs.length === 0 || submitting || activeOrderSubmissions.has(lockKey)) return;
    if (limitGuard?.isOverLimit) {
      limitGuard.reopenNotice();
      return setSliderResetKey((k) => k + 1);
    }
    if (customerInfo.phone.length > 0 && customerInfo.phone.length < 10) {
      setSliderResetKey((k) => k + 1);
      setFocusPhoneSignal((n) => n + 1);
      return setError('Please enter a 10-digit mobile number or leave it blank.');
    }

    activeOrderSubmissions.add(lockKey);
    setSubmitting(true);
    setError(null);
    try {
      const payload = buildDraftOrderSubmission(
        slug,
        sessionId,
        configs,
        customerInfo,
        smartPaperLayout
      );
      const order = await submitPrintOrder(slug, sessionId, token, payload);
      clearStoredDraftState(slug, sessionId);
      onOrderSubmitted(order, method);
    } catch (cause) {
      setError(mapOrderSubmitError(cause, slug));
      setSliderResetKey((k) => k + 1);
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
    customerName: customerInfo.name,
    customerPhone: customerInfo.phone,
    setCustomerName: (v: string) =>
      updateDraftCustomerField(slug, sessionId, 'customerName', v, setCustomerInfo),
    setCustomerPhone: (v: string) =>
      updateDraftCustomerField(slug, sessionId, 'customerPhone', v, setCustomerInfo),
    sliderResetKey,
    focusPhoneSignal,
    submitOrder,
  };
}
