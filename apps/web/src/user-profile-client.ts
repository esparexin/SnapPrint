import {
  CloseUserAccountRequest,
  CloseUserAccountRequestSchema,
  UpdateUserProfileRequest,
  UpdateUserProfileRequestSchema,
  User,
  UserSchema,
} from '@snapprint/contracts';
import { AuthApiError, getApiBaseUrl } from './auth-client.js';

/**
 * Updates the authenticated operator's user profile (name, email, phone, address).
 */
export async function updateUserProfile(
  data: UpdateUserProfileRequest,
  customFetch: typeof fetch = fetch
): Promise<User> {
  const validated = UpdateUserProfileRequestSchema.parse(data);
  const baseUrl = getApiBaseUrl();

  let res: Response;
  try {
    res = await customFetch(`${baseUrl}/auth/profile`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(validated),
    });
  } catch {
    throw new AuthApiError(
      'Network failure: unable to connect to server to update profile',
      0,
      'NETWORK_ERROR'
    );
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = payload?.code || 'PROFILE_UPDATE_FAILED';
    const message = payload?.message || `Profile update failed with status ${res.status}`;
    throw new AuthApiError(message, res.status, code);
  }

  return UserSchema.parse(payload.user);
}

/**
 * Closes the authenticated operator's account and revokes active sessions.
 */
export async function closeUserAccount(
  data: CloseUserAccountRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; message: string }> {
  const validated = CloseUserAccountRequestSchema.parse(data);
  const baseUrl = getApiBaseUrl();

  let res: Response;
  try {
    res = await customFetch(`${baseUrl}/auth/profile/close-account`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(validated),
    });
  } catch {
    throw new AuthApiError(
      'Network failure: unable to connect to server to close account',
      0,
      'NETWORK_ERROR'
    );
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = payload?.code || 'ACCOUNT_CLOSURE_FAILED';
    const message = payload?.message || `Account closure failed with status ${res.status}`;
    throw new AuthApiError(message, res.status, code);
  }

  return { success: true, message: payload?.message || 'Account closed successfully' };
}
