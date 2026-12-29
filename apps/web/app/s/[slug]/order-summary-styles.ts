import React from 'react';
import { OrderSubmissionRequestSchema, type OrderSubmissionRequest } from '@snapprint/contracts';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE, validateOptionalIndianMobile } from '@snapprint/domain';
import { clearStoredCustomerSession } from '../../../src/customer-client';
import { OrderApiError, submitPrintOrder } from '../../../src/order-client';
import * as draft from '../../../src/storefront-draft-storage';

export function buildValidatedOrderSubmission(params: {
  slug: string;
  sessionId: string;
  configs: import('@snapprint/contracts').DocumentPrintConfig[];
  customerInfo: { name: string; phone: string };
  smartPaperLayout?: import('@snapprint/contracts').SmartPaperLayout;
}) {
  const payload = draft.buildDraftOrderSubmission(
    params.slug,
    params.sessionId,
    params.configs,
    params.customerInfo,
    params.smartPaperLayout
  );
  return validateOrderSubmissionPayload(payload, params.customerInfo.phone);
}

const activeOrderSubmissions = new Set<string>();

export async function dispatchCustomerOrder(params: {
  slug: string;
  sessionId: string;
  token: string;
  data: OrderSubmissionRequest;
}): Promise<
  { ok: true; order: import('@snapprint/contracts').OrderRecord } | { ok: false; error: string }
> {
  const lockKey = `${params.slug}:${params.sessionId}`;
  if (activeOrderSubmissions.has(lockKey)) return { ok: false, error: '' };
  activeOrderSubmissions.add(lockKey);
  try {
    const order = await submitPrintOrder(params.slug, params.sessionId, params.token, params.data);
    draft.clearStoredDraftState(params.slug, params.sessionId);
    return { ok: true, order };
  } catch (cause) {
    return { ok: false, error: mapOrderSubmitError(cause, params.slug) };
  } finally {
    activeOrderSubmissions.delete(lockKey);
  }
}

export function validateOrderSubmissionPayload(
  payload: unknown,
  customerPhone: string
): { ok: true; data: OrderSubmissionRequest } | { ok: false; error: string; focusPhone?: boolean } {
  const phoneErr = validateOptionalIndianMobile(customerPhone);
  if (phoneErr) return { ok: false, error: phoneErr, focusPhone: true };
  const parsed = OrderSubmissionRequestSchema.safeParse(payload);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, error: parsed.error.issues[0]?.message || 'Invalid order details.' };
}

export const fallbackPaymentSettings = {
  enableCounterPayment: true,
  enableOnlinePayment: false,
  isRazorpayConfirmed: false,
};

export function mapOrderSubmitError(err: unknown, slug: string): string {
  if (err instanceof OrderApiError) {
    if (
      err.code === 'SESSION_MISMATCH' ||
      err.code === 'INVALID_SESSION_TOKEN' ||
      err.code === 'TENANT_MISMATCH'
    ) {
      clearStoredCustomerSession(slug);
      return 'Your session expired. Please refresh the page to start a fresh session.';
    }
    if (err.code === 'AGENT_OFFLINE' || err.code === 'NO_ACTIVE_PRINTER') {
      return 'This shop is currently unable to accept new print orders because printing hardware is offline. Please try again shortly.';
    }
    if (err.code === 'DOCUMENT_EXPIRED') {
      return DOCUMENT_EXPIRED_PRINT_MESSAGE;
    }
    if (err.code === 'SUBSCRIPTION_EXPIRED') {
      return 'This shop is currently unable to accept new print orders because the subscription has expired. Please contact the shop owner.';
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Order submission failed';
}

export const orderSummaryStyles = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
  } as React.CSSProperties,
  title: { margin: 0, fontSize: '14px', fontWeight: 600, color: '#0f172a' } as React.CSSProperties,
  recalculating: { fontSize: '11.5px', color: '#0284c7', fontWeight: 500 } as React.CSSProperties,
  errorBox: {
    padding: '8px 10px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '6px',
    color: '#b91c1c',
    fontSize: '12px',
    marginBottom: '10px',
  } as React.CSSProperties,
  totalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: '8px',
    borderTop: '1px solid #e2e8f0',
  } as React.CSSProperties,
  totalLabel: { fontSize: '12.5px', fontWeight: 600, color: '#334155' } as React.CSSProperties,
  totalSheets: { fontSize: '11px', color: '#64748b' } as React.CSSProperties,
  totalAmount: { fontSize: '17px', fontWeight: 700, color: '#0284c7' } as React.CSSProperties,
};
