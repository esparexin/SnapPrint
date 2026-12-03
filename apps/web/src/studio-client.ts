import {
  CreateShopInput,
  ShopActivationRequest,
  ShopCapabilitiesConfig,
  ShopLocation,
  ShopPaymentSettings,
  ShopWorkingHours,
  Studio,
  UpdateShopProfileInput,
} from '@snapprint/contracts';

export interface StudioOnboardingProfile extends Studio {
  tagline?: string;
  contactPhone?: string;
  contactEmail?: string;
  location?: ShopLocation;
  workingHours?: ShopWorkingHours;
  capabilities?: ShopCapabilitiesConfig;
  payment?: ShopPaymentSettings;
  readiness?: { canActivate: boolean; errors: string[] };
}

import { ApiClientError, ErrorFactory, getApiBaseUrl, requestApiJson } from './api-client.js';

export { getApiBaseUrl };

export class StudioApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string, errors?: string[]) {
    super(message, statusCode, code, errors);
    this.name = 'StudioApiError';
  }
}

const createStudioError: ErrorFactory<StudioApiError> = (message, statusCode, code, errors) =>
  new StudioApiError(message, statusCode, code, errors);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch
): Promise<T> {
  return requestApiJson<T, StudioApiError>(endpoint, {
    method: options.method,
    body: options.body,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createStudioError,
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
    customFetch
  );
}

export async function fetchMyStudios(
  customFetch?: typeof fetch
): Promise<{ studios: StudioOnboardingProfile[] }> {
  return requestJson<{ studios: StudioOnboardingProfile[] }>(
    '/studios/me',
    { method: 'GET' },
    customFetch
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
    customFetch
  );
}

export async function verifyStudioRazorpay(
  studioId: string,
  payload: { keyId: string; keySecret: string },
  customFetch?: typeof fetch
): Promise<{ isConfirmed: boolean; message: string }> {
  return requestJson<{ isConfirmed: boolean; message: string }>(
    `/studios/${encodeURIComponent(studioId)}/verify-razorpay`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}

export async function activateStudio(
  studioId: string,
  payload: ShopActivationRequest,
  customFetch?: typeof fetch
): Promise<{ studioId: string; status: string; activatedAt: string; publicUrl: string }> {
  return requestJson<{
    studioId: string;
    status: string;
    activatedAt: string;
    publicUrl: string;
  }>(
    `/studios/${encodeURIComponent(studioId)}/activate`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customFetch
  );
}
