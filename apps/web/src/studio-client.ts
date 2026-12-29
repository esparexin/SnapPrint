import {
  ApiValidationIssue,
  CreateShopInput,
  MyStudiosResponse,
  MyStudiosResponseSchema,
  ShopActivationRequest,
  ShopActivationResponse,
  ShopActivationResponseSchema,
  StudioOnboardingProfile,
  StudioOnboardingProfileSchema,
  UpdateShopProfileInput,
  VerifyRazorpayConfigResponse,
  VerifyRazorpayConfigResponseSchema,
} from '@snapprint/contracts';

export type { StudioOnboardingProfile } from '@snapprint/contracts';

import {
  ApiClientError,
  ErrorFactory,
  getApiBaseUrl,
  requestApiJson,
  SchemaParser,
} from './api-client.js';

export { getApiBaseUrl };

export class StudioApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'StudioApiError';
  }
}

const createStudioError: ErrorFactory<StudioApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new StudioApiError(message, statusCode, code, errors, issues);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch,
  schema?: SchemaParser<T>
): Promise<T> {
  return requestApiJson<T, StudioApiError>(endpoint, {
    method: options.method,
    body: options.body,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createStudioError,
    schema,
  });
}

export async function createStudio(
  payload: CreateShopInput,
  customFetch?: typeof fetch
): Promise<StudioOnboardingProfile> {
  return requestJson<StudioOnboardingProfile>(
    '/studios',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch,
    StudioOnboardingProfileSchema
  );
}

export async function fetchMyStudios(customFetch?: typeof fetch): Promise<MyStudiosResponse> {
  return requestJson<MyStudiosResponse>(
    '/studios/me',
    { method: 'GET' },
    customFetch,
    MyStudiosResponseSchema
  );
}

export async function updateStudioProfile(
  studioId: string,
  payload: UpdateShopProfileInput,
  customFetch?: typeof fetch
): Promise<StudioOnboardingProfile> {
  return requestJson<StudioOnboardingProfile>(
    `/studios/${encodeURIComponent(studioId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    customFetch,
    StudioOnboardingProfileSchema
  );
}

export async function verifyStudioRazorpay(
  studioId: string,
  payload: { keyId: string; keySecret: string },
  customFetch?: typeof fetch
): Promise<VerifyRazorpayConfigResponse> {
  return requestJson<VerifyRazorpayConfigResponse>(
    `/studios/${encodeURIComponent(studioId)}/verify-razorpay`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch,
    VerifyRazorpayConfigResponseSchema
  );
}

export async function activateStudio(
  studioId: string,
  payload: ShopActivationRequest,
  customFetch?: typeof fetch
): Promise<ShopActivationResponse> {
  return requestJson<ShopActivationResponse>(
    `/studios/${encodeURIComponent(studioId)}/activate`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch,
    ShopActivationResponseSchema
  );
}
