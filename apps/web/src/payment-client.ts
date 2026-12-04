import {
  CounterPaymentRequest,
  CounterPaymentRequestSchema,
  OrderRecord,
  OrderRecordSchema,
  PaymentHistoryResponse,
  PaymentHistoryResponseSchema,
  PaymentInitiateRequestSchema,
  PaymentInitiateResponse,
  PaymentInitiateResponseSchema,
  PaymentRecord,
  PaymentRecordSchema,
  PaymentVerifyRequest,
  PaymentVerifyRequestSchema,
} from '@snapprint/contracts';
import { ApiClientError, ErrorFactory, requestApiJson } from './api-client.js';

export class PaymentApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string) {
    super(message, statusCode, code);
    this.name = 'PaymentApiError';
  }
}

const createPaymentError: ErrorFactory<PaymentApiError> = (message, statusCode, code) =>
  new PaymentApiError(message, statusCode, code);

export async function initiateOnlinePayment(
  slug: string,
  orderId: string,
  token?: string
): Promise<PaymentInitiateResponse> {
  const payload = { orderId, method: 'razorpay' as const };
  PaymentInitiateRequestSchema.parse(payload);

  const headers: Record<string, string> = {};
  if (token) headers['x-session-token'] = token;

  return requestApiJson<PaymentInitiateResponse, PaymentApiError>(
    `/public/studios/${encodeURIComponent(slug)}/orders/${encodeURIComponent(orderId)}/pay/initiate`,
    {
      method: 'POST',
      headers,
      json: payload,
      createError: createPaymentError,
      fallbackMessage: (status) => `Payment initiation failed with status ${status}`,
      schema: PaymentInitiateResponseSchema,
    }
  );
}

export async function verifyOnlinePayment(
  slug: string,
  orderId: string,
  payload: PaymentVerifyRequest,
  token?: string
): Promise<PaymentRecord> {
  PaymentVerifyRequestSchema.parse(payload);

  const headers: Record<string, string> = {};
  if (token) headers['x-session-token'] = token;

  return requestApiJson<PaymentRecord, PaymentApiError>(
    `/public/studios/${encodeURIComponent(slug)}/orders/${encodeURIComponent(orderId)}/pay/verify`,
    {
      method: 'POST',
      headers,
      json: payload,
      createError: createPaymentError,
      fallbackMessage: (status) => `Payment verification failed with status ${status}`,
      schema: PaymentRecordSchema,
    }
  );
}

export async function fetchCustomerPaymentHistory(
  slug: string,
  orderId: string,
  token?: string
): Promise<PaymentHistoryResponse> {
  const headers: Record<string, string> = {};
  if (token) headers['x-session-token'] = token;

  return requestApiJson<PaymentHistoryResponse, PaymentApiError>(
    `/public/studios/${encodeURIComponent(slug)}/orders/${encodeURIComponent(orderId)}/payments`,
    {
      method: 'GET',
      headers,
      cache: 'no-store',
      createError: createPaymentError,
      fallbackMessage: (status) => `Failed to fetch payment history with status ${status}`,
      schema: PaymentHistoryResponseSchema,
    }
  );
}

export async function recordOperatorCounterPayment(
  studioId: string,
  orderId: string,
  payload: CounterPaymentRequest
): Promise<{ payment: PaymentRecord; order: OrderRecord }> {
  CounterPaymentRequestSchema.parse(payload);

  const data = await requestApiJson<{ payment: unknown; order: unknown }, PaymentApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/payments/counter`,
    {
      method: 'POST',
      headers: { 'x-studio-id': studioId },
      credentials: 'include',
      json: payload,
      createError: createPaymentError,
      fallbackMessage: (status) => `Failed to record counter payment with status ${status}`,
    }
  );

  return {
    payment: PaymentRecordSchema.parse(data.payment),
    order: OrderRecordSchema.parse(data.order),
  };
}

export async function syncOperatorOrderPayment(
  studioId: string,
  orderId: string
): Promise<{ synced: boolean; order: OrderRecord }> {
  const data = await requestApiJson<{ synced: boolean; order: unknown }, PaymentApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/payments/sync`,
    {
      method: 'POST',
      headers: { 'x-studio-id': studioId },
      credentials: 'include',
      createError: createPaymentError,
      fallbackMessage: (status) => `Failed to verify online payment with status ${status}`,
    }
  );

  return {
    synced: Boolean(data.synced),
    order: OrderRecordSchema.parse(data.order),
  };
}
