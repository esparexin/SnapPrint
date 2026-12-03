export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return `http://${host}:3001`;
    }
  }
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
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
  onAbortError?: () => E;
}

const defaultErrorFactory: ErrorFactory<ApiClientError> = (message, statusCode, code, errors) =>
  new ApiClientError(message, statusCode, code, errors);

function resolveUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) {
    return endpoint;
  }
  return `${getApiBaseUrl()}${endpoint}`;
}

function buildErrorMessage(
  payloadMessage: unknown,
  fallbackMessage: string | ((status: number) => string) | undefined,
  status: number
): string {
  if (typeof payloadMessage === 'string' && payloadMessage.length > 0) {
    return payloadMessage;
  }
  if (typeof fallbackMessage === 'function') {
    return fallbackMessage(status);
  }
  return fallbackMessage || `Request failed with status ${status}`;
}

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
  }

  return {
    url: resolveUrl(endpoint),
    init: {
      method,
      headers,
      ...(requestBody !== undefined ? { body: requestBody } : {}),
      ...(credentials !== undefined ? { credentials } : {}),
      ...(cache !== undefined ? { cache } : {}),
      ...(signal !== undefined ? { signal } : {}),
    } as RequestInit,
    fetchImpl,
    buildError: (createError ?? defaultErrorFactory) as ErrorFactory<Error>,
    fallbackMessage,
    defaultErrorCode,
    networkErrorMessage,
    networkErrorCode,
    rethrowAbort,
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
  const body = payload as { message?: unknown; code?: string; errors?: string[] } | null;
  return spec.buildError(
    buildErrorMessage(body?.message, spec.fallbackMessage, status),
    status,
    body?.code || spec.defaultErrorCode,
    body?.errors
  );
}

async function performFetch<E extends Error>(
  spec: ReturnType<typeof buildRequestSpec<E>>
): Promise<Response> {
  let res: Response;
  try {
    res = await spec.fetchImpl(spec.url, spec.init);
  } catch (err: unknown) {
    throw normalizeFetchException(err, spec);
  }

  if (!res.ok) {
    const payload = typeof res.json === 'function' ? await res.json().catch(() => null) : null;
    throw createErrorFromPayload(res.status, payload, spec);
  }

  return res;
}

export function requestApiResponse<E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> = {}
): Promise<Response> {
  return performFetch(buildRequestSpec(endpoint, options));
}

export async function requestApiJson<T, E extends Error = ApiClientError>(
  endpoint: string,
  options: ApiRequestOptions<E> & { schema?: SchemaParser<T> } = {}
): Promise<T> {
  const { schema, ...rest } = options;
  const spec = buildRequestSpec(endpoint, rest, 'application/json');
  let res: Response;
  try {
    res = await spec.fetchImpl(spec.url, spec.init);
  } catch (err: unknown) {
    throw normalizeFetchException(err, spec);
  }
  const data = typeof res.json === 'function' ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    throw createErrorFromPayload(res.status, data, spec);
  }
  return schema ? schema.parse(data) : (data as T);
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
