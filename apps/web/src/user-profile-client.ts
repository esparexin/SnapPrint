import {
  CloseUserAccountRequest,
  CloseUserAccountRequestSchema,
  UpdateUserProfileRequest,
  UpdateUserProfileRequestSchema,
  User,
  UserSchema,
} from '@snapprint/contracts';
import { requestApiJson } from './api-client.js';
import { AuthApiError } from './auth-client.js';

const createAuthError = (message: string, statusCode: number, code?: string) =>
  new AuthApiError(message, statusCode, code);

/**
 * Updates the authenticated operator's user profile (name, email, phone, address).
 */
export async function updateUserProfile(
  data: UpdateUserProfileRequest,
  customFetch: typeof fetch = fetch
): Promise<User> {
  const validated = UpdateUserProfileRequestSchema.parse(data);
  const payload = await requestApiJson<{ user?: unknown }>('/auth/profile', {
    method: 'PATCH',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    fallbackMessage: (status) => `Profile update failed with status ${status}`,
    defaultErrorCode: 'PROFILE_UPDATE_FAILED',
    networkErrorMessage: 'Network failure: unable to connect to server to update profile',
  });
  return UserSchema.parse(payload?.user);
}

/**
 * Closes the authenticated operator's account and revokes active sessions.
 */
export async function closeUserAccount(
  data: CloseUserAccountRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; message: string }> {
  const validated = CloseUserAccountRequestSchema.parse(data);
  const payload = await requestApiJson<{ message?: string }>('/auth/profile/close-account', {
    method: 'POST',
    credentials: 'include',
    json: validated,
    fetchImpl: customFetch,
    createError: createAuthError,
    fallbackMessage: (status) => `Account closure failed with status ${status}`,
    defaultErrorCode: 'ACCOUNT_CLOSURE_FAILED',
    networkErrorMessage: 'Network failure: unable to connect to server to close account',
  });
  return { success: true, message: payload?.message || 'Account closed successfully' };
}
