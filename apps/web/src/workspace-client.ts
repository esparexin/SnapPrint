import {
  ApiValidationIssue,
  InviteStaffRequest,
  InviteStaffResponse,
  InviteStaffResponseSchema,
  OperatorStudiosResponse,
  OperatorStudiosResponseSchema,
  RevokeStaffResponse,
  RevokeStaffResponseSchema,
  StaffMember,
  StaffRosterArrayResponseSchema,
  Studio,
  StudioDetailsResponse,
  StudioDetailsResponseSchema,
  StudioMetricsResponse,
  StudioMetricsResponseSchema,
  StudioProfileUpdateResponse,
  StudioProfileUpdateResponseSchema,
  StudioSchema,
  UpdateStudioProfileRequest,
  UpdateStudioSettingsRequest,
} from '@snapprint/contracts';

import {
  ApiClientError,
  ErrorFactory,
  getApiBaseUrl,
  requestApiJson,
  SchemaParser,
} from './api-client.js';

import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests.js';
import { browserRequests, authenticatedRequestKey } from './request-store.js';

export { getApiBaseUrl };

export class WorkspaceApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'WorkspaceApiError';
  }
}

const createWorkspaceError: ErrorFactory<WorkspaceApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new WorkspaceApiError(message, statusCode, code, errors, issues);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch,
  schema?: SchemaParser<T>
): Promise<T> {
  return requestApiJson<T, WorkspaceApiError>(endpoint, {
    method: options.method,
    body: options.body,
    signal: options.signal ?? undefined,
    credentials: 'include',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createWorkspaceError,
    schema,
  });
}

export function clearStudioMetricsCache(studioId: string) {
  browserRequests.invalidate(operatorRequestKey(studioId, 'metrics'));
}

export function fetchStudioMetrics(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<StudioMetricsResponse> {
  const load = (signal: AbortSignal) =>
    requestApiJson(`/studios/${encodeURIComponent(studioId)}/metrics`, {
      credentials: 'include',
      fetchImpl: customFetch,
      signal,
      schema: StudioMetricsResponseSchema,
      createError: createWorkspaceError,
    });
  return signal
    ? load(signal)
    : browserRequests.read(operatorRequestKey(studioId, 'metrics'), load, {
        staleMs: STUDIO_RECONCILE_MS,
      });
}

export async function fetchStudioStaff(
  studioId: string,
  customFetch?: typeof fetch
): Promise<StaffMember[]> {
  return requestJson<StaffMember[]>(
    `/studios/${encodeURIComponent(studioId)}/staff`,
    { method: 'GET' },
    customFetch,
    StaffRosterArrayResponseSchema
  );
}

const STUDIO_STALE_MS = 10_000;

export function clearStudioCache(studioId?: string): void {
  if (studioId) browserRequests.invalidate(operatorRequestKey(studioId, 'studio'));
  browserRequests.invalidate(authenticatedRequestKey('operator', 'studios'));
}

export function fetchOperatorStudios(customFetch?: typeof fetch): Promise<OperatorStudiosResponse> {
  const load = () =>
    requestJson<OperatorStudiosResponse>(
      '/operator/studios',
      { method: 'GET' },
      customFetch,
      OperatorStudiosResponseSchema
    );
  return customFetch
    ? load()
    : browserRequests.read(authenticatedRequestKey('operator', 'studios'), load, {
        staleMs: STUDIO_STALE_MS,
      });
}

export function fetchStudio(
  studioId: string,
  customFetch?: typeof fetch,
  signal?: AbortSignal
): Promise<StudioDetailsResponse> {
  const load = (signal?: AbortSignal) =>
    requestJson<StudioDetailsResponse>(
      `/studios/${encodeURIComponent(studioId)}`,
      { method: 'GET', signal },
      customFetch,
      StudioDetailsResponseSchema
    );
  return customFetch || signal
    ? load(signal)
    : browserRequests.read(operatorRequestKey(studioId, 'studio'), load, {
        staleMs: STUDIO_STALE_MS,
      });
}

export async function inviteStudioStaff(
  studioId: string,
  payload: InviteStaffRequest,
  customFetch?: typeof fetch
): Promise<InviteStaffResponse> {
  return requestJson<InviteStaffResponse>(
    `/studios/${encodeURIComponent(studioId)}/staff/invite`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch,
    InviteStaffResponseSchema
  );
}

export async function revokeStudioStaff(
  studioId: string,
  staffId: string,
  customFetch?: typeof fetch
): Promise<RevokeStaffResponse> {
  return requestJson<RevokeStaffResponse>(
    `/studios/${encodeURIComponent(studioId)}/staff/${encodeURIComponent(staffId)}`,
    { method: 'DELETE' },
    customFetch,
    RevokeStaffResponseSchema
  );
}

export async function updateStudioProfile(
  studioId: string,
  payload: UpdateStudioProfileRequest,
  customFetch?: typeof fetch
): Promise<StudioProfileUpdateResponse> {
  clearStudioCache(studioId);
  return requestJson<StudioProfileUpdateResponse>(
    `/studios/${encodeURIComponent(studioId)}/profile`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    customFetch,
    StudioProfileUpdateResponseSchema
  );
}

export async function updateStudioSettings(
  studioId: string,
  settings: UpdateStudioSettingsRequest,
  customFetch?: typeof fetch
): Promise<Studio> {
  clearStudioCache(studioId);
  return requestJson<Studio>(
    `/studios/${encodeURIComponent(studioId)}/settings`,
    {
      method: 'PATCH',
      body: JSON.stringify(settings),
    },
    customFetch,
    StudioSchema
  );
}

export { verifyStudioRazorpay } from './studio-client.js';

export function createFallbackStudio(id: string, slug = '', name = ''): Studio {
  return {
    id,
    slug,
    name: name.trim(),
    status: 'active',
    settings: { currency: 'INR', autoApproveOrders: false, isAcceptingOrders: true },
    createdAt: '',
    updatedAt: '',
  };
}
