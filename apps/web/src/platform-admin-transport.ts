import { ApiValidationIssue } from '@snapprint/contracts';
import {
  ApiClientError,
  ErrorFactory,
  getApiBaseUrl,
  requestApiJson,
  SchemaParser,
} from './api-client.js';
import { browserRequests, RequestKey } from './request-store.js';

export { getApiBaseUrl };

export class PlatformAdminApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'PlatformAdminApiError';
  }
}

export const createPlatformAdminError: ErrorFactory<PlatformAdminApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new PlatformAdminApiError(message, statusCode, code, errors, issues);

export async function adminRequestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch,
  schema?: SchemaParser<T>,
  invalidates: readonly RequestKey[] = []
): Promise<T> {
  const result = await requestApiJson<T, PlatformAdminApiError>(endpoint, {
    method: options.method,
    body: options.body,
    signal: options.signal ?? undefined,
    schema,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createPlatformAdminError,
  });
  for (const key of invalidates) browserRequests.invalidate(key);
  return result;
}

export function buildAdminQueryString(
  entries: Record<string, string | number | undefined>
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(entries)) {
    if (v !== undefined && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
