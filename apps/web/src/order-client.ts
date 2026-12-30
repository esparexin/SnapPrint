import {
  ApiValidationIssue,
  DocumentDeletionResponse,
  DocumentDeletionResponseSchema,
  DocumentPrintConfig,
  OrderListQuery,
  OrderListResponse,
  OrderQueueFilter,
  OrderListResponseSchema,
  OrderPrintRetryResponse,
  OrderPrintRetryResponseSchema,
  OrderRecord,
  OrderRecordSchema,
  OrderSubmissionRequest,
  OrderStatus,
  QuoteRequestSchema,
  QuoteResponse,
  QuoteResponseSchema,
  SmartPaperLayout,
} from '@snapprint/contracts';
import {
  isCompatibleSmartPaperOrder,
  isCompatibleSmartPaperQuote,
  SMART_PAPER_LAYOUT_CONFIRMATION_ERROR,
} from '@snapprint/domain';
import { ApiClientError, ErrorFactory, requestApiBlob, requestApiJson } from './api-client.js';

export class OrderApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'OrderApiError';
  }
}

const createOrderError: ErrorFactory<OrderApiError> = (message, statusCode, code, errors, issues) =>
  new OrderApiError(message, statusCode, code, errors, issues);

export async function requestPrintQuote(
  slug: string,
  sessionId: string,
  token: string,
  items: DocumentPrintConfig[],
  signal?: AbortSignal,
  smartPaperLayout?: SmartPaperLayout
): Promise<QuoteResponse> {
  const payload = { items, ...(smartPaperLayout ? { smartPaperLayout } : {}) };
  QuoteRequestSchema.parse(payload);

  const quote = await requestApiJson<QuoteResponse, OrderApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/quote`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      json: payload,
      signal,
      rethrowAbort: true,
      createError: createOrderError,
      fallbackMessage: (status) => `Quote calculation failed with status ${status}`,
      schema: QuoteResponseSchema,
    }
  );
  if (smartPaperLayout && !isCompatibleSmartPaperQuote(smartPaperLayout, quote)) {
    throw new OrderApiError(
      SMART_PAPER_LAYOUT_CONFIRMATION_ERROR,
      422,
      'SMART_PAPER_LAYOUT_UNCONFIRMED'
    );
  }
  return quote;
}

export async function submitPrintOrder(
  slug: string,
  sessionId: string,
  token: string,
  payload: OrderSubmissionRequest
): Promise<OrderRecord> {
  const order = await requestApiJson<OrderRecord, OrderApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/orders`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      json: payload,
      createError: createOrderError,
      fallbackMessage: (status) => `Order submission failed with status ${status}`,
      schema: OrderRecordSchema,
    }
  );
  if (payload.smartPaperLayout && !isCompatibleSmartPaperOrder(payload.smartPaperLayout, order)) {
    throw new OrderApiError(
      SMART_PAPER_LAYOUT_CONFIRMATION_ERROR,
      422,
      'SMART_PAPER_LAYOUT_UNCONFIRMED'
    );
  }
  return order;
}

export async function fetchOrderDetails(
  slug: string,
  sessionId: string,
  token: string,
  orderId: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<OrderRecord> {
  return requestApiJson<OrderRecord, OrderApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      createError: createOrderError,
      fetchImpl,
      signal,
      fallbackMessage: (status) => `Failed to fetch order with status ${status}`,
      schema: OrderRecordSchema,
    }
  );
}

export type OrderQueueFilterStatus = OrderQueueFilter;

export async function fetchOperatorOrderQueue(
  studioId: string,
  status?: OrderQueueFilterStatus,
  options?: Omit<OrderListQuery, 'status'>,
  signal?: AbortSignal
): Promise<OrderListResponse> {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (options?.search) params.set('search', options.search);
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.skip !== undefined) params.set('skip', String(options.skip));
  const query = params.toString();

  return requestApiJson<OrderListResponse, OrderApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders${query ? `?${query}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      createError: createOrderError,
      signal,
      fallbackMessage: (statusCode) => `Failed to load order queue with status ${statusCode}`,
      schema: OrderListResponseSchema,
    }
  );
}

export async function fetchOperatorDocumentBlob(
  studioId: string,
  orderId: string,
  assetId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<{ blob: Blob; mimeType: string }> {
  return requestApiBlob<OrderApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(assetId)}/preview`,
    {
      method: 'GET',
      credentials: 'include',
      defaultMimeType: 'application/pdf',
      signal,
      fetchImpl: customFetch,
      createError: createOrderError,
      fallbackMessage: (status) => `Failed to fetch document preview (HTTP ${status})`,
    }
  );
}

export async function updateOperatorOrderStatus(
  studioId: string,
  orderId: string,
  status: OrderStatus,
  notes?: string,
  confirmedHandover?: boolean
): Promise<OrderRecord> {
  return requestApiJson<OrderRecord, OrderApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      credentials: 'include',
      json: { status, notes, confirmedHandover },
      createError: createOrderError,
      fallbackMessage: (statusCode) => `Failed to update order status with status ${statusCode}`,
      schema: OrderRecordSchema,
    }
  );
}

export async function deleteOperatorOrderDocument(
  studioId: string,
  orderId: string,
  assetId: string
): Promise<DocumentDeletionResponse> {
  return requestApiJson(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(assetId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      createError: createOrderError,
      fallbackMessage: (status) => `Failed to delete document with status ${status}`,
      schema: DocumentDeletionResponseSchema,
    }
  );
}

export async function retryOperatorOrderPrint(
  studioId: string,
  orderId: string
): Promise<OrderPrintRetryResponse> {
  return requestApiJson<OrderPrintRetryResponse, OrderApiError>(
    `/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/retry-print`,
    {
      method: 'POST',
      credentials: 'include',
      createError: createOrderError,
      fallbackMessage: (status) => `Failed to retry print jobs with status ${status}`,
      schema: OrderPrintRetryResponseSchema,
    }
  );
}
