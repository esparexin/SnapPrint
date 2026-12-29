import { StandardApiErrorResponseSchema } from '@snapprint/contracts';
import { parseValidatedResponse, stripEmptyJsonContentType } from './api-response-validator.js';

const DISALLOWED_HOST_RE =
  /^(?:localhost|.+\.localhost|\[::1\]|::1|0\.0\.0\.0|127(?:\.\d{1,3}){3})$/;

function isValidNonLocalApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !DISALLOWED_HOST_RE.test(parsed.hostname.trim().toLowerCase())
    );
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  const host = typeof window !== 'undefined' ? window.location?.hostname : undefined;
  if (host === 'localhost' || host === '127.0.0.1') {
    return `http://${host}:3001`;
  }
  const raw = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_API_URL : undefined;
  const configuredUrl = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
  const isProd = typeof process !== 'undefined' && process.env.NODE_ENV === 'production';

  if (configuredUrl && (!(host || isProd) || isValidNonLocalApiUrl(configuredUrl))) {
    return configuredUrl;
  }
  if (host || isProd) {
    throw new ApiClientError(
      'API base URL is not configured for this environment (NEXT_PUBLIC_API_URL).',
      0,
      'API_URL_NOT_CONFIGURED'
    );
  }
  return 'http://127.0.0.1:3001';
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string,
    public errors?: string[]
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export type ErrorFactory<E extends Error = ApiClientError> = (
  message: string,
  statusCode: number,
  code?: string,
  errors?: string[]
) => E;

export interface SchemaParser<T> {
  parse: (value: unknown) => T;
}

export interface ApiRequestOptions<E extends Error = ApiClientError> {
  method?: string;
  body?: BodyInit | null;
  json?: unknown;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  cache?: RequestCache;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  createError?: ErrorFactory<E>;
  fallbackMessage?: string | ((status: number) => string);
  defaultErrorCode?: string;
  networkErrorMessage?: string;
  networkErrorCode?: string;
  rethrowAbort?: boolean;
  acceptNotModified?: boolean;
  onAbortError?: () => E;
}

const defaultErrorFactory: ErrorFactory<ApiClientError> = (message, statusCode, code, errors) =>
  new ApiClientError(message, statusCode, code, errors);

function buildRequestSpec<E extends Error>(
  endpoint: string,
  options: ApiRequestOptions<E>,
  defaultAccept?: string
) {
  const {
    method = 'GET',
    body,
    json,
    headers: customHeaders,
    credentials,
    cache,
    signal,
    fetchImpl = fetch,
    createError,
    fallbackMessage,
    defaultErrorCode,
    networkErrorMessage,
    networkErrorCode = 'NETWORK_ERROR',
    rethrowAbort = false,
    acceptNotModified = false,
    onAbortError,
  } = options;

  const headers: Record<string, string> = {
    ...(defaultAccept ? { Accept: defaultAccept } : {}),
    ...(customHeaders || {}),
  };
  let requestBody = body;
  if (json !== undefined) {
    if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(json);
  } else {
    stripEmptyJsonContentType(headers, requestBody);
  }

  const buildError = (createError ?? defaultErrorFactory) as ErrorFactory<Error>;
  let url: string;
  try {
    url = /^https?:\/\//i.test(endpoint) ? endpoint : `${getApiBaseUrl()}${endpoint}`;
  } catch (err: unknown) {
    throw err instanceof ApiClientError
      ? buildError(err.message, err.statusCode, err.code, err.errors)
      : err;
  }

  return {
    url,
    init: {
      method,
      headers,
      ...(requestBody !== undefined ? { body: requestBody } : {}),
      ...(credentials !== undefined ? { credentials } : {}),
      ...(cache !== undefined ? { cache } : {}),
      ...(signal !== undefined ? { signal } : {}),
    } as RequestInit,
    fetchImpl:
      typeof globalThis !== 'undefined' && fetchImpl === globalThis.fetch
        ? fetchImpl.bind(globalThis)
        : fetchImpl,
    buildError,
    fallbackMessage,
    defaultErrorCode,
    networkErrorMessage,
    networkErrorCode,
    rethrowAbort,
    acceptNotModified,
    onAbortError,
  };
}

function normalizeFetchException<E extends Error>(
  err: unknown,
  spec: ReturnType<typeof buildRequestSpec<E>>
): Error {
  if (err instanceof DOMException && err.name === 'AbortError') {
    if (spec.rethrowAbort) return err;
    if (spec.onAbortError) return spec.onAbortError();
  }
  const msg =
    spec.networkErrorMessage || (err instanceof Error ? err.message : 'Network request failed');
  return spec.buildError(msg, 0, spec.networkErrorCode);
}

function createErrorFromPayload<E extends Error>(
  status: number,
  payload: unknown,
  spec: ReturnType<typeof buildRequestSpec<E>>
): Error {
  const parsed = StandardApiErrorResponseSchema.partial().safeParse(payload);
  const body = parsed.success ? parsed.data : undefined;
  const fallback =
    typeof spec.fallbackMessage === 'function'
      ? spec.fallbackMessage(status)
      : spec.fallbackMessage;
  const msg = body?.message || fallback || `Request failed with status ${status}`;
  return spec.buildError(msg, status, body?.code || spec.defaultErrorCode, body?.errors);
}

async function performFetch<E extends Error>(
  spec: ReturnType<typeof buildRequestSpec<E>>
): Promise<Response> {
  let res: Response;
  try {
    res = await (0, spec.fetchImpl)(spec.url, spec.init);
  } catch (err: unknown) {
    throw normalizeFetchException(err, spec);
  }
  if (!res.ok && !(spec.acceptNotModified && res.status === 304)) {
    const payload = typeof res.json === 'function' ? await res.json().catch(() => null) : null;
    throw createErrorFromPayload(res.status, payload, spec);
  }
  return res;
}

export function requestApiResponse<E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> = {}
): Promise<Response> {
  try {
    return performFetch(buildRequestSpec(endpoint, options));
  } catch (err: unknown) {
    return Promise.reject(err);
  }
}

export async function requestApiJson<T, E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> & { schema?: SchemaParser<T> } = {}
): Promise<T> {
  const { schema, ...rest } = options;
  const spec = buildRequestSpec(endpoint, rest, 'application/json');
  let res: Response;
  try {
    res = await (0, spec.fetchImpl)(spec.url, spec.init);
  } catch (err: unknown) {
    throw normalizeFetchException(err, spec);
  }
  const data = typeof res.json === 'function' ? await res.json().catch(() => null) : null;
  if (!res.ok) throw createErrorFromPayload(res.status, data, spec);
  return schema ? parseValidatedResponse(endpoint, data, schema, spec.buildError) : (data as T);
}

export async function requestApiVoid<E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> = {}
): Promise<void> {
  await performFetch(buildRequestSpec(endpoint, options));
}

export async function requestApiBlob<E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> & { defaultMimeType?: string } = {}
): Promise<{ blob: Blob; mimeType: string }> {
  const { defaultMimeType = 'application/octet-stream', ...rest } = options;
  const res = await performFetch(buildRequestSpec(endpoint, rest));
  const mimeType = res.headers.get('content-type') || defaultMimeType;
  const blob = await res.blob();
  return { blob, mimeType };
}
