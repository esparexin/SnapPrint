import {
  ApiValidationIssue,
  CancelEmailChangeRequest,
  CancelEmailChangeRequestSchema,
  CancelEmailChangeResponse,
  CancelEmailChangeResponseSchema,
  CloseUserAccountRequest,
  CloseUserAccountRequestSchema,
  CloseUserAccountResponseSchema,
  ConfirmEmailChangeRequest,
  ConfirmEmailChangeRequestSchema,
  ConfirmEmailChangeResponse,
  ConfirmEmailChangeResponseSchema,
  RequestCurrentEmailOtpResponse,
  RequestCurrentEmailOtpResponseSchema,
  RequestNewEmailOtpRequest,
  RequestNewEmailOtpRequestSchema,
  RequestNewEmailOtpResponse,
  RequestNewEmailOtpResponseSchema,
  UpdateUserProfileRequest,
  UpdateUserProfileRequestSchema,
  UpdateUserProfileResponseSchema,
  User,
  VerifyCurrentEmailOtpRequest,
  VerifyCurrentEmailOtpRequestSchema,
  VerifyCurrentEmailOtpResponse,
  VerifyCurrentEmailOtpResponseSchema,
} from '@snapprint/contracts';
import { requestApiJson } from './api-client.js';
import { AuthApiError, invalidateCurrentUserRequest } from './auth-client.js';

const createAuthError = (
  message: string,
  statusCode: number,
  code?: string,
  errors?: string[],
  issues?: ApiValidationIssue[]
) => new AuthApiError(message, statusCode, code, errors, issues);

/**
 * Updates the authenticated operator's user profile (name, email, phone, address).
 */
export async function updateUserProfile(
  data: UpdateUserProfileRequest,
  customFetch: typeof fetch = fetch
): Promise<User> {
  const validated = UpdateUserProfileRequestSchema.parse(data);
  const payload = await requestApiJson('/auth/profile', {
    method: 'PATCH',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    fallbackMessage: (status) => `Profile update failed with status ${status}`,
    defaultErrorCode: 'PROFILE_UPDATE_FAILED',
    networkErrorMessage: 'Network failure: unable to connect to server to update profile',
    schema: UpdateUserProfileResponseSchema,
  });
  return payload.user;
}

/**
 * Closes the authenticated operator's account and revokes active sessions.
 */
export async function closeUserAccount(
  data: CloseUserAccountRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; message: string }> {
  const validated = CloseUserAccountRequestSchema.parse(data);
  const payload = await requestApiJson('/auth/profile/close-account', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    fallbackMessage: (status) => `Account closure failed with status ${status}`,
    defaultErrorCode: 'ACCOUNT_CLOSURE_FAILED',
    networkErrorMessage: 'Network failure: unable to connect to server to close account',
    schema: CloseUserAccountResponseSchema,
  });
  return { success: true, message: payload.message || 'Account closed successfully' };
}

export async function requestCurrentEmailChangeOtp(
  customFetch: typeof fetch = fetch
): Promise<RequestCurrentEmailOtpResponse> {
  return requestApiJson('/auth/profile/email-change/request-current', {
    method: 'POST',
    credentials: 'include',
    json: {},
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'EMAIL_CHANGE_ERROR',
    networkErrorMessage: 'Network failure: unable to request verification code',
    schema: RequestCurrentEmailOtpResponseSchema,
  });
}

export async function verifyCurrentEmailChangeOtp(
  data: VerifyCurrentEmailOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<VerifyCurrentEmailOtpResponse> {
  const validated = VerifyCurrentEmailOtpRequestSchema.parse(data);
  return requestApiJson('/auth/profile/email-change/verify-current', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'EMAIL_CHANGE_ERROR',
    networkErrorMessage: 'Network failure: unable to verify code',
    schema: VerifyCurrentEmailOtpResponseSchema,
  });
}

export async function requestNewEmailChangeOtp(
  data: RequestNewEmailOtpRequest,
  customFetch: typeof fetch = fetch
): Promise<RequestNewEmailOtpResponse> {
  const validated = RequestNewEmailOtpRequestSchema.parse(data);
  return requestApiJson('/auth/profile/email-change/request-new', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'EMAIL_CHANGE_ERROR',
    networkErrorMessage: 'Network failure: unable to send code to replacement email',
    schema: RequestNewEmailOtpResponseSchema,
  });
}

export async function confirmEmailChange(
  data: ConfirmEmailChangeRequest,
  customFetch: typeof fetch = fetch
): Promise<ConfirmEmailChangeResponse> {
  const validated = ConfirmEmailChangeRequestSchema.parse(data);
  const res = await requestApiJson('/auth/profile/email-change/confirm', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'EMAIL_CHANGE_ERROR',
    networkErrorMessage: 'Network failure: unable to confirm email change',
    schema: ConfirmEmailChangeResponseSchema,
  });
  invalidateCurrentUserRequest('logout');
  return res;
}

export async function cancelEmailChange(
  data: CancelEmailChangeRequest,
  customFetch: typeof fetch = fetch
): Promise<CancelEmailChangeResponse> {
  const validated = CancelEmailChangeRequestSchema.parse(data);
  return requestApiJson('/auth/profile/email-change/cancel', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    defaultErrorCode: 'EMAIL_CHANGE_ERROR',
    networkErrorMessage: 'Network failure: unable to cancel email change',
    schema: CancelEmailChangeResponseSchema,
  });
}
