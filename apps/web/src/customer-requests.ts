import { OrderRecord } from '@snapprint/contracts';
import { fetchOrderDetails } from './order-client';
import { browserRequests } from './request-store';

export function customerRequestScope(slug: string) {
  return ['customer', slug.trim().toLowerCase()] as const;
}

export function customerOrderRequest(
  slug: string,
  sessionId: string,
  token: string,
  orderId: string,
  fetchImpl: typeof fetch = fetch
) {
  return {
    key: [...customerRequestScope(slug), 'session', sessionId, 'order', orderId, token] as const,
    load: (signal: AbortSignal) =>
      fetchOrderDetails(slug, sessionId, token, orderId, fetchImpl, signal),
  };
}

export function primeSubmittedOrder(slug: string, token: string, order: OrderRecord) {
  const { key, load } = customerOrderRequest(slug, order.sessionId, token, order.orderId);
  browserRequests.prime(key, load, order);
}
