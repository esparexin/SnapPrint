import {
  ApiValidationIssue,
  CustomerSessionResponse,
  CustomerSessionResponseSchema,
  OrderRecord,
  OrderRecordSchema,
  PublicStudio,
  PublicStudioSchema,
} from '@snapprint/contracts';
import { isSessionActive, isTerminalOrderStatus } from '@snapprint/domain';
import { ApiClientError, ErrorFactory, requestApiJson } from './api-client.js';
import { browserRequests } from './request-store.js';
import { customerOrderRequest, customerRequestScope } from './customer-requests.js';
import { OrderApiError } from './order-client.js';
import { clearAllDraftStatesForSlug } from './storefront-draft-storage.js';

export class CustomerApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'CustomerApiError';
  }
}

export const createCustomerError: ErrorFactory<CustomerApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new CustomerApiError(message, statusCode, code, errors, issues);

export function getSessionStorageKey(slug: string): string {
  return `snapprint_customer_session_${slug.trim().toLowerCase()}`;
}

export function getActiveOrderStorageKey(slug: string): string {
  return `snapprint_active_order_${slug.trim().toLowerCase()}`;
}

/** Resolves safe public studio info by its stable slug. */
export async function fetchPublicStudio(
  slug: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<PublicStudio> {
  return requestApiJson<PublicStudio, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}`,
    {
      method: 'GET',
      cache: 'no-store',
      signal,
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
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<CustomerSessionResponse> {
  return requestApiJson<CustomerSessionResponse, CustomerApiError>(
    `/public/studios/${encodeURIComponent(slug)}/sessions`,
    {
      method: 'POST',
      signal,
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
  browserRequests.clear([...customerRequestScope(slug), 'session']);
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
    return OrderRecordSchema.parse(JSON.parse(raw));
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

  if (sessionId && cached.sessionId !== sessionId) {
    clearStoredCustomerActiveOrder(slug);
    return { order: null, shouldRotateSession: false };
  }
  if (isTerminalOrderStatus(cached.status)) {
    clearStoredCustomerActiveOrder(slug);
    return { order: null, shouldRotateSession: true };
  }
  if (!sessionId || !token) return { order: cached, shouldRotateSession: false };
  const { key, load } = customerOrderRequest(slug, sessionId, token, cached.orderId, fetchImpl);
  try {
    const fresh = await browserRequests.read(key, load);
    if (isTerminalOrderStatus(fresh.status)) {
      clearStoredCustomerActiveOrder(slug);
      return { order: null, shouldRotateSession: true };
    }
    storeCustomerActiveOrder(slug, fresh);
    return { order: fresh, shouldRotateSession: false };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    if (err instanceof OrderApiError && err.statusCode > 0) {
      clearStoredCustomerActiveOrder(slug);
      return { order: null, shouldRotateSession: false };
    }
    return { order: cached, shouldRotateSession: false };
  }
}

function openCustomerSession(slug: string, rotate: boolean, fetchImpl: typeof fetch) {
  const scope = [...customerRequestScope(slug), 'session'];
  const rotationKey = [...scope, 'rotate'];
  const rotationPending = browserRequests.snapshot(rotationKey).fetching;
  if (rotate && !rotationPending) clearStoredCustomerSession(slug);
  const requiresNewSession = rotate || rotationPending;
  return browserRequests.read(
    requiresNewSession ? rotationKey : [...scope, 'create'],
    async (signal) => {
      const cached = requiresNewSession ? null : getStoredCustomerSession(slug);
      if (cached) return cached;
      const created = await createCustomerSession(slug, fetchImpl, signal);
      signal.throwIfAborted();
      storeCustomerSession(slug, created);
      return created;
    },
    { retainMs: 0 },
    true
  );
}

export function rotateCustomerSession(slug: string, customFetch: typeof fetch = fetch) {
  return openCustomerSession(slug, true, customFetch);
}

export function ensureCustomerSession(slug: string, customFetch: typeof fetch = fetch) {
  return openCustomerSession(slug, false, customFetch);
}
