import {
  AuthResponse,
  AuthResponseSchema,
  LoginRequest,
  LoginRequestSchema,
  OtpDispatchResponse,
  OtpDispatchResponseSchema,
  RequestOwnerLoginOtpRequest,
  RequestOwnerLoginOtpRequestSchema,
  RequestOwnerRegistrationOtpRequest,
  RequestOwnerRegistrationOtpRequestSchema,
  VerifyOwnerLoginOtpRequest,
  VerifyOwnerLoginOtpRequestSchema,
  VerifyOwnerRegistrationOtpRequest,
  VerifyOwnerRegistrationOtpRequestSchema,
} from '@snapprint/contracts';
import {
  ApiClientError,
  ErrorFactory,
  getApiBaseUrl,
  requestApiJson,
  requestApiVoid,
  SchemaParser,
} from './api-client.js';

export { getApiBaseUrl };

export class AuthApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string) {
    super(message, statusCode, code);
    this.name = 'AuthApiError';
  }
}

const createAuthError: ErrorFactory<AuthApiError> = (message, statusCode, code) =>
  new AuthApiError(message, statusCode, code);

async function postAuthJson<T>(
  endpoint: string,
  body: unknown,
  schema: SchemaParser<T>,
  customFetch: typeof fetch = fetch
): Promise<T> {
  return requestApiJson<T, AuthApiError>(endpoint, {
    method: 'POST',
    credentials: 'include',
    json: body,
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'AUTH_ERROR',
    networkErrorMessage: 'Network failure: unable to connect to authentication server',
    schema,
  });
}

export async function fetchCurrentUser(
  customFetch: typeof fetch = fetch
): Promise<AuthResponse | null> {
  try {
    return await requestApiJson<AuthResponse, AuthApiError>('/auth/me', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      fetchImpl: customFetch,
      createError: createAuthError,
      fallbackMessage: 'Failed to verify session',
      networkErrorMessage: 'Network failure: unable to communicate with authentication service',
      schema: AuthResponseSchema,
    });
  } catch (err) {
    if (err instanceof AuthApiError && (err.statusCode === 401 || err.statusCode === 403)) {
      return null;
    }
    throw err;
  }
}

/**
 * ARCHITECTURAL RULE: Password-based authentication is disabled for interactive user flows.
 * SnapPrint exclusively uses passwordless Email OTP authentication for operators and owners.
 * Do not use loginOperator with email + password in production UI. Use requestOwnerLoginOtp/verifyOwnerLoginOtp instead.
 */
export async function loginOperator(
  credentials: LoginRequest,
  customFetch: typeof fetch = fetch
): Promise<AuthResponse> {
  const validated = LoginRequestSchema.parse(credentials);
  return postAuthJson('/auth/login', validated, AuthResponseSchema, customFetch);
}

export async function requestOwnerRegistrationOtp(
  data: RequestOwnerRegistrationOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<OtpDispatchResponse> {
  const validated = RequestOwnerRegistrationOtpRequestSchema.parse(data);
  return postAuthJson('/auth/register', validated, OtpDispatchResponseSchema, customFetch);
}

export async function verifyOwnerRegistrationOtp(
  data: VerifyOwnerRegistrationOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<AuthResponse> {
  const validated = VerifyOwnerRegistrationOtpRequestSchema.parse(data);
  return postAuthJson('/auth/register/verify', validated, AuthResponseSchema, customFetch);
}

export async function requestOwnerLoginOtp(
  data: RequestOwnerLoginOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<OtpDispatchResponse> {
  const validated = RequestOwnerLoginOtpRequestSchema.parse(data);
  return postAuthJson('/auth/login/otp/request', validated, OtpDispatchResponseSchema, customFetch);
}

export async function verifyOwnerLoginOtp(
  data: VerifyOwnerLoginOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<AuthResponse> {
  const validated = VerifyOwnerLoginOtpRequestSchema.parse(data);
  return postAuthJson('/auth/login/otp/verify', validated, AuthResponseSchema, customFetch);
}

export async function logoutOperator(customFetch: typeof fetch = fetch): Promise<void> {
  await requestApiVoid('/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
    fetchImpl: customFetch,
    createError: createAuthError,
    fallbackMessage: 'Server error occurred during logout',
    defaultErrorCode: 'LOGOUT_FAILED',
    networkErrorMessage: 'Network failure: unable to reach authentication server to logout',
  });
}

export async function signOutToHome(customFetch: typeof fetch = fetch): Promise<void> {
  await logoutOperator(customFetch);
  if (typeof window !== 'undefined') {
    window.location.replace('/');
  }
}
