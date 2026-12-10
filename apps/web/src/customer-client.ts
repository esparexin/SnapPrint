import {
  CustomerSessionResponse,
  CustomerSessionResponseSchema,
  OrderRecord,
  PublicStudio,
  PublicStudioSchema,
} from '@snapprint/contracts';
import { isSessionActive } from '@snapprint/domain';
import { ApiClientError, ErrorFactory, requestApiJson } from './api-client.js';
import { clearAllDraftStatesForSlug } from './storefront-draft-storage.js';

export class CustomerApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string) {
    super(message, statusCode, code);
    this.name = 'CustomerApiError';
  }
}

export const createCustomerError: ErrorFactory<CustomerApiError> = (message, statusCode, code) =>
  new CustomerApiError(message, statusCode, code);

export function getSessionStorageKey(slug: string): string {
  return `snapprint_customer_session_${slug.trim().toLowerCase()}`;
}

export function getActiveOrderStorageKey(slug: string): string {
  return `snapprint_active_order_${slug.trim().toLowerCase()}`;
}

/** Resolves safe public studio info by its stable slug. */
export async function fetchPublicStudio(
  slug: string,
  customFetch: typeof fetch = fetch
): Promise<PublicStudio> {
  return requestApiJson<PublicStudio, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}`,
    {
      method: 'GET',
      cache: 'no-store',
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: 'Studio could not be resolved',
      defaultErrorCode: 'FETCH_FAILED',
      networkErrorMessage: 'Unable to connect to studio server',
      schema: PublicStudioSchema,
    }
  );
}

/** Initializes a new customer session on the server. */
export async function createCustomerSession(
  slug: string,
  customFetch: typeof fetch = fetch
): Promise<CustomerSessionResponse> {
  return requestApiJson<CustomerSessionResponse, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions`,
    {
      method: 'POST',
      fetchImpl: customFetch,
      createError: createCustomerError,
      fallbackMessage: 'Failed to initialize customer session',
      defaultErrorCode: 'SESSION_INIT_FAILED',
      networkErrorMessage: 'Unable to connect to session service',
      schema: CustomerSessionResponseSchema,
    }
  );
}

/** Retrieves active cached session from sessionStorage. */
export function getStoredCustomerSession(slug: string): CustomerSessionResponse | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;

  try {
    const raw = window.sessionStorage.getItem(getSessionStorageKey(slug));
    if (!raw) return null;

    const parsed = CustomerSessionResponseSchema.parse(JSON.parse(raw));
    if (!isSessionActive(parsed.session)) {
      window.sessionStorage.removeItem(getSessionStorageKey(slug));
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

/** Persists session in sessionStorage. */
export function storeCustomerSession(slug: string, data: CustomerSessionResponse): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;

  try {
    window.sessionStorage.setItem(getSessionStorageKey(slug), JSON.stringify(data));
  } catch {
    // QuotaExceeded or private browsing restriction
  }
}

/** Clears cached customer session from sessionStorage. */
export function clearStoredCustomerSession(slug: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;

  try {
    window.sessionStorage.removeItem(getSessionStorageKey(slug));
    window.sessionStorage.removeItem(getActiveOrderStorageKey(slug));
    clearAllDraftStatesForSlug(slug);
  } catch {
    /* ignore */
  }
}

/** Persists actively placed order in sessionStorage. */
export function storeCustomerActiveOrder(slug: string, order: OrderRecord): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(getActiveOrderStorageKey(slug), JSON.stringify(order));
  } catch {
    /* ignore quota */
  }
}

/** Retrieves the currently active submitted order from sessionStorage. */
export function getStoredCustomerActiveOrder(slug: string): OrderRecord | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(getActiveOrderStorageKey(slug));
    if (!raw) return null;
    return JSON.parse(raw) as OrderRecord;
  } catch {
    return null;
  }
}

/** Clears cached active order from sessionStorage. */
export function clearStoredCustomerActiveOrder(slug: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(getActiveOrderStorageKey(slug));
  } catch {
    /* ignore */
  }
}

export interface ResolvedActiveOrderResult {
  order: OrderRecord | null;
  shouldRotateSession: boolean;
}

/**
 * Resolves the cached active order against the server and indicates when a terminal order cleared.
 */
export async function resolveStoredCustomerActiveOrder(
  slug: string,
  sessionId?: string,
  token?: string,
  fetchImpl: typeof fetch = fetch
): Promise<ResolvedActiveOrderResult> {
  const cached = getStoredCustomerActiveOrder(slug);
  if (!cached) return { order: null, shouldRotateSession: false };

  if (cached.status === 'completed' || cached.status === 'cancelled') {
    clearStoredCustomerActiveOrder(slug);
    return { order: null, shouldRotateSession: true };
  }

  if (!sessionId || !token || !cached.orderId) {
    return { order: cached, shouldRotateSession: false };
  }

  try {
    const fresh = await requestApiJson<OrderRecord, CustomerApiError>(
      `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/orders/${encodeURIComponent(cached.orderId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        fetchImpl,
        createError: createCustomerError,
      }
    );
    if (fresh.status === 'completed' || fresh.status === 'cancelled') {
      clearStoredCustomerActiveOrder(slug);
      return { order: null, shouldRotateSession: true };
    }
    storeCustomerActiveOrder(slug, fresh);
    return { order: fresh, shouldRotateSession: false };
  } catch (err) {
    if (err instanceof CustomerApiError && err.statusCode > 0) {
      clearStoredCustomerActiveOrder(slug);
      return { order: null, shouldRotateSession: false };
    }
    return { order: cached, shouldRotateSession: false };
  }
}

/**
 * Validates the cached active order against the server and cleans up terminal/invalid orders.
 */
export async function getValidStoredCustomerActiveOrder(
  slug: string,
  sessionId?: string,
  token?: string,
  fetchImpl: typeof fetch = fetch
): Promise<OrderRecord | null> {
  const result = await resolveStoredCustomerActiveOrder(slug, sessionId, token, fetchImpl);
  return result.order;
}

/**
 * Clears cached session/order/drafts and initializes a fresh server session.
 */
export async function rotateCustomerSession(
  slug: string,
  customFetch: typeof fetch = fetch
): Promise<CustomerSessionResponse> {
  clearStoredCustomerSession(slug);
  const created = await createCustomerSession(slug, customFetch);
  storeCustomerSession(slug, created);
  return created;
}

/** Ensures an active session exists without duplicate creation. */
export async function ensureCustomerSession(
  slug: string,
  customFetch: typeof fetch = fetch
): Promise<CustomerSessionResponse> {
  const cached = getStoredCustomerSession(slug);
  if (cached) return cached;

  const created = await createCustomerSession(slug, customFetch);
  storeCustomerSession(slug, created);
  return created;
}
