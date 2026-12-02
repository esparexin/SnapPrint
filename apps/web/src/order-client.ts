import {
  DocumentPrintConfig,
  OrderListResponse,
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
} from '@snapprint/contracts';
import { getApiBaseUrl } from './auth-client.js';

export class OrderApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string
  ) {
    super(message);
    this.name = 'OrderApiError';
  }
}

export async function requestPrintQuote(
  slug: string,
  sessionId: string,
  token: string,
  items: DocumentPrintConfig[],
  signal?: AbortSignal
): Promise<QuoteResponse> {
  QuoteRequestSchema.parse({ items });

  const url = `${getApiBaseUrl()}/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/quote`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ items }),
    signal,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Quote calculation failed with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return QuoteResponseSchema.parse(data);
}

export async function submitPrintOrder(
  slug: string,
  sessionId: string,
  token: string,
  payload: OrderSubmissionRequest
): Promise<OrderRecord> {
  const url = `${getApiBaseUrl()}/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/orders`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Order submission failed with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return OrderRecordSchema.parse(data);
}

export async function fetchOrderDetails(
  slug: string,
  sessionId: string,
  token: string,
  orderId: string
): Promise<OrderRecord> {
  const url = `${getApiBaseUrl()}/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/orders/${encodeURIComponent(orderId)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Failed to fetch order with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return OrderRecordSchema.parse(data);
}

export type OrderQueueFilterStatus = OrderStatus | 'open';

export async function fetchOperatorOrderQueue(
  studioId: string,
  status?: OrderQueueFilterStatus,
  options?: { limit?: number; skip?: number }
): Promise<OrderListResponse> {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.skip !== undefined) params.set('skip', String(options.skip));
  const query = params.toString();
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/orders${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Failed to load order queue with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return OrderListResponseSchema.parse(data);
}

export function getOperatorDocumentDownloadUrl(
  studioId: string,
  orderId: string,
  assetId: string
): string {
  return `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(assetId)}/download`;
}

export async function fetchOperatorDocumentBlob(
  studioId: string,
  orderId: string,
  assetId: string,
  customFetch: typeof fetch = fetch
): Promise<{ blob: Blob; mimeType: string }> {
  const url = getOperatorDocumentDownloadUrl(studioId, orderId, assetId);
  const res = await customFetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new OrderApiError(
      data?.message || `Failed to fetch document preview (HTTP ${res.status})`,
      res.status,
      data?.code
    );
  }

  const mimeType = res.headers.get('content-type') || 'application/pdf';
  const blob = await res.blob();
  return { blob, mimeType };
}

export async function updateOperatorOrderStatus(
  studioId: string,
  orderId: string,
  status: OrderStatus,
  notes?: string,
  confirmedHandover?: boolean
): Promise<OrderRecord> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/status`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, notes, confirmedHandover }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Failed to update order status with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return OrderRecordSchema.parse(data);
}

export async function deleteOperatorOrderDocument(
  studioId: string,
  orderId: string,
  assetId: string
): Promise<{ success: boolean; orderId: string; assetId: string; deletedAt: string }> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(assetId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    credentials: 'include',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Failed to delete document with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return data;
}

export async function retryOperatorOrderPrint(
  studioId: string,
  orderId: string
): Promise<OrderPrintRetryResponse> {
  const url = `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/orders/${encodeURIComponent(orderId)}/retry-print`;
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new OrderApiError(
      data?.message || `Failed to retry print jobs with status ${res.status}`,
      res.status,
      data?.code
    );
  }

  return OrderPrintRetryResponseSchema.parse(data);
}
