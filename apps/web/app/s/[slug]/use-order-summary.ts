'use client';

import { useEffect, useState } from 'react';
import type * as C from '@snapprint/contracts';
import * as domain from '@snapprint/domain';
import { requestPrintQuote, submitPrintOrder } from '../../../src/order-client';
import * as draft from '../../../src/storefront-draft-storage';
import { getPageSelectionValidationError } from './document-print-workflow-helpers';
import { mapOrderSubmitError } from './order-summary-styles';

interface UseOrderSummaryOptions {
  slug: string;
  sessionId: string;
  token: string;
  configs: C.DocumentPrintConfig[];
  pageCounts?: Record<string, number>;
  smartPaperLayout?: C.SmartPaperLayout;
  onOrderSubmitted: (order: C.OrderRecord, method?: 'cash' | 'online') => void;
}

const activeOrderSubmissions = new Set<string>();

type QuoteState = { key: string; quote: C.QuoteResponse } | null;

export function useOrderSummary(opts: UseOrderSummaryOptions) {
  const { slug, sessionId, token, configs, pageCounts, smartPaperLayout, onOrderSubmitted } = opts;
  const [quoteState, setQuoteState] = useState<QuoteState>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerInfo, setCustomerInfo] = useState(() =>
    draft.getDraftCustomerInfo(slug, sessionId)
  );
  const [sliderResetKey, setSliderResetKey] = useState(0);
  const [focusPhoneSignal, setFocusPhoneSignal] = useState(0);
  const payloadHash = JSON.stringify([configs, pageCounts ?? {}, smartPaperLayout ?? null]);
  const requestKey = `${slug}:${sessionId}:${token}:${payloadHash}`;
  const isCompat = (q: C.QuoteResponse) =>
    !smartPaperLayout || domain.isCompatibleSmartPaperQuote(smartPaperLayout, q);
  const quote =
    quoteState?.key === requestKey && isCompat(quoteState.quote) ? quoteState.quote : null;

  useEffect(() => setCustomerInfo(draft.getDraftCustomerInfo(slug, sessionId)), [slug, sessionId]);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    const clearQuote = (msg: string | null) => {
      setQuoteState(null);
      setLoadingQuote(false);
      setError(msg);
    };
    if (configs.length === 0 || !sessionId || !token) return clearQuote(null);
    const pageError = getPageSelectionValidationError(configs, pageCounts);
    if (pageError) return clearQuote(pageError);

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
        if (mounted) setQuoteState({ key: requestKey, quote: nextQuote });
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (mounted) {
          setQuoteState(null);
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
  }, [slug, sessionId, token, requestKey]);

  async function submitOrder(
    method: 'cash' | 'online' = 'cash',
    limitGuard?: { isOverLimit: boolean; reopenNotice: () => void }
  ) {
    const lockKey = `${slug}:${sessionId}`;
    if (configs.length === 0 || submitting || activeOrderSubmissions.has(lockKey)) return;
    if (!quote || !isCompat(quote)) {
      setSliderResetKey((k) => k + 1);
      if (smartPaperLayout) setError(domain.SMART_PAPER_LAYOUT_CONFIRMATION_ERROR);
      return;
    }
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
      const payload = draft.buildDraftOrderSubmission(
        slug,
        sessionId,
        configs,
        customerInfo,
        smartPaperLayout
      );
      const order = await submitPrintOrder(slug, sessionId, token, payload);
      draft.clearStoredDraftState(slug, sessionId);
      onOrderSubmitted(order, method);
    } catch (cause) {
      setError(mapOrderSubmitError(cause, slug));
      setSliderResetKey((k) => k + 1);
    } finally {
      activeOrderSubmissions.delete(lockKey);
      setSubmitting(false);
    }
  }

  const updateField = (field: 'customerName' | 'customerPhone', v: string) =>
    draft.updateDraftCustomerField(slug, sessionId, field, v, setCustomerInfo);

  return {
    quote,
    loadingQuote,
    submitting,
    error,
    customerName: customerInfo.name,
    customerPhone: customerInfo.phone,
    setCustomerName: (v: string) => updateField('customerName', v),
    setCustomerPhone: (v: string) => updateField('customerPhone', v),
    sliderResetKey,
    focusPhoneSignal,
    submitOrder,
  };
}
