import {
  ApiValidationIssue,
  RequeuePrintJobResponse,
  RequeuePrintJobResponseSchema,
  StudioPrintJobsQuery,
  StudioPrintJobsResponse,
  StudioPrintJobsResponseSchema,
} from '@snapprint/contracts';
import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';

export class PrintQueueApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'PrintQueueApiError';
  }
}

const createQueueError: ErrorFactory<PrintQueueApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new PrintQueueApiError(message, statusCode, code, errors, issues);

export async function fetchStudioPrintJobs(
  studioId: string,
  query: StudioPrintJobsQuery = {},
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<StudioPrintJobsResponse> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.skip !== undefined) params.set('skip', String(query.skip));
  const qs = params.toString();

  return requestApiJson<StudioPrintJobsResponse, PrintQueueApiError>(
    `/studios/${encodeURIComponent(studioId)}/jobs${qs ? `?${qs}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal,
      fetchImpl,
      createError: createQueueError,
      fallbackMessage: (status) => `Failed to load print queue (HTTP ${status})`,
      schema: StudioPrintJobsResponseSchema,
    }
  );
}

export async function requeueStudioPrintJob(
  studioId: string,
  jobId: string,
  fetchImpl: typeof fetch = fetch
): Promise<RequeuePrintJobResponse> {
  return requestApiJson<RequeuePrintJobResponse, PrintQueueApiError>(
    `/studios/${encodeURIComponent(studioId)}/jobs/${encodeURIComponent(jobId)}/requeue`,
    {
      method: 'POST',
      credentials: 'include',
      json: {},
      fetchImpl,
      createError: createQueueError,
      fallbackMessage: (status) => `Failed to requeue print job (HTTP ${status})`,
      schema: RequeuePrintJobResponseSchema,
    }
  );
}

export function getStudioEventsUrl(studioId: string): string {
  return `${getApiBaseUrl()}/studios/${encodeURIComponent(studioId)}/events`;
}
