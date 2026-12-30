'use client';

import { useEffect, useState } from 'react';
import type {
  DocumentPrintConfig,
  OrderRecord,
  QuoteResponse,
  SmartPaperLayout,
} from '@snapprint/contracts';
import {
  isCompatibleSmartPaperQuote,
  SMART_PAPER_LAYOUT_CONFIRMATION_ERROR,
} from '@snapprint/domain';
import { requestPrintQuote } from '../../../src/order-client';
import * as draft from '../../../src/storefront-draft-storage';
import { getPageSelectionValidationError } from './document-print-workflow-helpers';
import { buildValidatedOrderSubmission, dispatchCustomerOrder } from './order-summary-styles';

type OrderOpts = {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  pageCounts?: Record<string, number>;
  smartPaperLayout?: SmartPaperLayout;
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
};
export function useOrderSummary(opts: OrderOpts) {
  const { slug, sessionId, token, configs, pageCounts, smartPaperLayout, onOrderSubmitted } = opts;
  const [quoteState, setQuoteState] = useState<{ key: string; quote: QuoteResponse } | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ form: string | null; phone: string | null }>({
    form: null,
    phone: null,
  });
  const [customerInfo, setCustomerInfo] = useState(() =>
    draft.getDraftCustomerInfo(slug, sessionId)
  );
  const [sliderResetKey, setSliderResetKey] = useState(0);
  const [focusPhoneSignal, setFocusPhoneSignal] = useState(0);
  const requestKey = `${slug}:${sessionId}:${token}:${JSON.stringify([configs, pageCounts ?? {}, smartPaperLayout ?? null])}`;
  const isCompat = (q: QuoteResponse) =>
    !smartPaperLayout || isCompatibleSmartPaperQuote(smartPaperLayout, q);
  const quote =
    quoteState?.key === requestKey && isCompat(quoteState.quote) ? quoteState.quote : null;

  useEffect(() => {
    if (sessionId) setCustomerInfo(draft.getDraftCustomerInfo(slug, sessionId));
  }, [slug, sessionId]);
  useEffect(() => {
    let mounted = true;
    const ctrl = new AbortController();
    const clearQuote = (form: string | null) => {
      setQuoteState(null);
      setLoadingQuote(false);
      setErrors((prev) => ({ ...prev, form }));
    };
    if (configs.length === 0 || !sessionId || !token) return clearQuote(null);
    const pageError = getPageSelectionValidationError(configs, pageCounts);
    if (pageError) return clearQuote(pageError);

    setLoadingQuote(true);
    setErrors((prev) => ({ ...prev, form: null }));

    async function loadQuote() {
      try {
        const q = await requestPrintQuote(
          slug,
          sessionId,
          token,
          configs,
          ctrl.signal,
          smartPaperLayout
        );
        if (mounted) setQuoteState({ key: requestKey, quote: q });
      } catch (cause) {
        if (!ctrl.signal.aborted && mounted)
          clearQuote(cause instanceof Error ? cause.message : 'Failed to calculate quote');
      } finally {
        if (mounted && !ctrl.signal.aborted) setLoadingQuote(false);
      }
    }

    const timer = setTimeout(loadQuote, 250);
    return () => {
      mounted = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [slug, sessionId, token, requestKey]);

  async function submitOrder(
    method: 'cash' | 'online' = 'cash',
    limitGuard?: { isOverLimit: boolean; reopenNotice: () => void }
  ) {
    if (configs.length === 0 || submitting) return;
    const fail = (form: string | null, phone: string | null = null) => {
      if (form !== null || phone !== null) setErrors({ form, phone });
      setSliderResetKey((k) => k + 1);
    };
    if (!quote || !isCompat(quote)) {
      return fail(smartPaperLayout ? SMART_PAPER_LAYOUT_CONFIRMATION_ERROR : null);
    }
    if (limitGuard?.isOverLimit) return limitGuard.reopenNotice(), fail(null);
    const validated = buildValidatedOrderSubmission({
      slug,
      sessionId,
      configs,
      customerInfo,
      smartPaperLayout,
    });
    if (!validated.ok) {
      if (validated.focusPhone) setFocusPhoneSignal((n) => n + 1);
      return fail(
        validated.focusPhone ? null : validated.error,
        validated.focusPhone ? validated.error : null
      );
    }
    setErrors({ form: null, phone: null });
    setSubmitting(true);
    const res = await dispatchCustomerOrder({ slug, sessionId, token, data: validated.data });
    setSubmitting(false);
    if (res.ok) onOrderSubmitted(res.order, method);
    else fail(res.error || null);
  }
  const updateField = (field: 'customerName' | 'customerPhone', v: string) => {
    if (field === 'customerPhone' && errors.phone) setErrors((p) => ({ ...p, phone: null }));
    draft.updateDraftCustomerField(slug, sessionId, field, v, setCustomerInfo);
  };
  return {
    quote,
    loadingQuote,
    submitting,
    error: errors.form,
    phoneError: errors.phone,
    customerName: customerInfo.name,
    customerPhone: customerInfo.phone,
    setCustomerName: (v: string) => updateField('customerName', v),
    setCustomerPhone: (v: string) => updateField('customerPhone', v),
    sliderResetKey,
    focusPhoneSignal,
    submitOrder,
  };
}
