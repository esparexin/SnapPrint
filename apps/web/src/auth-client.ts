import {
  ApiValidationIssue,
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
import { resetAuthenticatedRequests } from './request-store.js';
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
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'AuthApiError';
  }
}

const createAuthError: ErrorFactory<AuthApiError> = (message, statusCode, code, errors, issues) =>
  new AuthApiError(message, statusCode, code, errors, issues);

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

let authSessionEpoch = 0;
let lastAuthMutation: 'none' | 'login' | 'logout' = 'none';
let inFlightCurrentUser: {
  epoch: number;
  promise: Promise<AuthResponse | null>;
} | null = null;

export function invalidateCurrentUserRequest(kind: 'login' | 'logout' = 'login'): void {
  authSessionEpoch += 1;
  resetAuthenticatedRequests(kind === 'login');
  lastAuthMutation = kind;
  inFlightCurrentUser = null;
}

export function resetAuthClientStateForTests(): void {
  resetAuthenticatedRequests();
  authSessionEpoch = 0;
  lastAuthMutation = 'none';
  inFlightCurrentUser = null;
}

async function executeCurrentUserRequest(
  customFetch: typeof fetch,
  retryCount = 0
): Promise<AuthResponse | null> {
  const requestEpoch = authSessionEpoch;
  try {
    const user = await requestApiJson<AuthResponse, AuthApiError>('/auth/me', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      fetchImpl: customFetch,
      createError: createAuthError,
      fallbackMessage: 'Failed to verify session',
      networkErrorMessage: 'Network failure: unable to communicate with authentication service',
      schema: AuthResponseSchema,
    });
    if (requestEpoch !== authSessionEpoch) {
      if (lastAuthMutation === 'logout') return null;
      return retryCount < 1 ? executeCurrentUserRequest(customFetch, retryCount + 1) : null;
    }
    return user;
  } catch (err) {
    if (requestEpoch !== authSessionEpoch && lastAuthMutation === 'logout') {
      return null;
    }
    if (err instanceof AuthApiError && err.statusCode === 401) {
      if (requestEpoch !== authSessionEpoch && lastAuthMutation === 'login' && retryCount < 1) {
        return executeCurrentUserRequest(customFetch, retryCount + 1);
      }
      return null;
    }
    throw err;
  }
}

export async function fetchCurrentUser(
  customFetch: typeof fetch = fetch
): Promise<AuthResponse | null> {
  if (customFetch !== fetch) {
    return executeCurrentUserRequest(customFetch);
  }
  if (inFlightCurrentUser && inFlightCurrentUser.epoch === authSessionEpoch) {
    return inFlightCurrentUser.promise;
  }
  const requestEpoch = authSessionEpoch;
  const promise = executeCurrentUserRequest(customFetch).finally(() => {
    if (inFlightCurrentUser?.promise === promise) {
      inFlightCurrentUser = null;
    }
  });
  inFlightCurrentUser = { epoch: requestEpoch, promise };
  return promise;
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
  const res = await postAuthJson('/auth/login', validated, AuthResponseSchema, customFetch);
  invalidateCurrentUserRequest('login');
  return res;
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
  const res = await postAuthJson(
    '/auth/register/verify',
    validated,
    AuthResponseSchema,
    customFetch
  );
  invalidateCurrentUserRequest('login');
  return res;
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
  const res = await postAuthJson(
    '/auth/login/otp/verify',
    validated,
    AuthResponseSchema,
    customFetch
  );
  invalidateCurrentUserRequest('login');
  return res;
}

export async function logoutOperator(customFetch: typeof fetch = fetch): Promise<void> {
  invalidateCurrentUserRequest('logout');
  try {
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
  } catch (error) {
    resetAuthenticatedRequests();
    throw error;
  }
  invalidateCurrentUserRequest('logout');
}

export async function signOutToHome(customFetch: typeof fetch = fetch): Promise<void> {
  await logoutOperator(customFetch);
  if (typeof window !== 'undefined') {
    window.location.replace('/');
  }
}
