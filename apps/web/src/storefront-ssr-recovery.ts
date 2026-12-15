import { PublicStudio } from '@snapprint/contracts';
import { ApiClientError } from './api-client.js';
import { CustomerApiError, fetchPublicStudio } from './customer-client.js';

export interface StorefrontSsrErrorInfo {
  message: string;
  statusCode: number;
  code?: string;
  transient: boolean;
}

const TRANSIENT_STATUS_CODES = new Set([0, 408, 429]);
export const STOREFRONT_RECOVERY_DELAYS_MS = [200, 600] as const;

/**
 * Classifies whether a storefront lookup failure is transient (eligible for bounded
 * client-side retry) versus deterministic (`400` / `404` / non-retryable `4xx`).
 */
export function isTransientStorefrontError(statusCode?: number, code?: string): boolean {
  if (code === 'INVALID_STUDIO_SLUG' || code === 'STUDIO_NOT_FOUND') return false;
  if (statusCode === undefined) return false;
  if (TRANSIENT_STATUS_CODES.has(statusCode)) return true;
  if (statusCode >= 500) return true;
  if (code === 'NETWORK_ERROR') return true;
  return false;
}

/** Extracts safe error status and transient classification for SSR-to-client handoff. */
export function classifyStorefrontSsrError(err: unknown): StorefrontSsrErrorInfo {
  if (err instanceof ApiClientError) {
    return {
      message: err.message,
      statusCode: err.statusCode,
      ...(err.code ? { code: err.code } : {}),
      transient: isTransientStorefrontError(err.statusCode, err.code),
    };
  }
  const message = err instanceof Error ? err.message : 'Studio could not be resolved';
  return { message, statusCode: 500, transient: true };
}

/** Resolves initial loading, error, and client-fetch behavior from SSR props. */
export function resolveInitialStorefrontState(
  initialStudio: PublicStudio | null,
  initialError?: string | null,
  initialErrorStatus?: number,
  initialErrorCode?: string
): {
  loading: boolean;
  error: CustomerApiError | null;
  skipClientFetch: boolean;
} {
  if (initialStudio) {
    return { loading: false, error: null, skipClientFetch: false };
  }
  if (!initialError) {
    return { loading: true, error: null, skipClientFetch: false };
  }
  const status = initialErrorStatus ?? 500;
  if (isTransientStorefrontError(status, initialErrorCode)) {
    return { loading: true, error: null, skipClientFetch: false };
  }
  return {
    loading: false,
    error: new CustomerApiError(initialError, status, initialErrorCode),
    skipClientFetch: true,
  };
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Fetches public studio metadata with bounded backoff retries strictly on transient
 * failures (`429`, `408`, `5xx`, or network failures), honoring `AbortSignal` cancellation.
 */
export async function fetchPublicStudioWithRecovery(
  slug: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal,
  retryDelaysMs: readonly number[] = STOREFRONT_RECOVERY_DELAYS_MS
): Promise<PublicStudio> {
  let attempt = 0;
  while (true) {
    try {
      return await fetchPublicStudio(slug, customFetch, signal);
    } catch (err: unknown) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      const status = err instanceof ApiClientError ? err.statusCode : undefined;
      const code = err instanceof ApiClientError ? err.code : undefined;
      if (!isTransientStorefrontError(status, code) || attempt >= retryDelaysMs.length) {
        throw err;
      }
      const delayMs = retryDelaysMs[attempt] ?? 0;
      attempt += 1;
      await sleepWithAbort(delayMs, signal);
    }
  }
}
