import { describe, expect, it, vi } from 'vitest';
import {
  cancelEmailChange,
  closeUserAccount,
  confirmEmailChange,
  requestCurrentEmailChangeOtp,
  requestNewEmailChangeOtp,
  updateUserProfile,
  verifyCurrentEmailChangeOtp,
} from './user-profile-client.js';

describe('user-profile-client', () => {
  it('updateUserProfile makes PATCH request with validated payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: {
          id: 'usr_1',
          email: 'updated@example.com',
          name: 'Updated Name',
          status: 'active',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      }),
    });

    const user = await updateUserProfile(
      {
        name: 'Updated Name',
        phone: '+919876543210',
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/profile'),
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
      })
    );
    expect(user.name).toBe('Updated Name');
  });

  it('closeUserAccount makes POST request with confirmation payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Account closed successfully' }),
    });

    const res = await closeUserAccount(
      {
        confirmPhrase: 'CLOSE MY ACCOUNT',
        reason: 'Leaving platform',
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/profile/close-account'),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );
    expect(res.success).toBe(true);
  });

  it('email-change client functions validate payloads and call expected endpoints', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/request-current')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            challengeId: 'ech_test_challenge_1234',
            maskedCurrentEmail: 'o***r@example.com',
            resendCooldownSeconds: 60,
            retryAfterSeconds: 60,
            expiresAt: '2026-12-08T17:00:00.000Z',
          }),
        };
      }
      if (url.includes('/verify-current')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            challengeId: 'ech_test_challenge_1234',
            status: 'current_verified',
            expiresAt: '2026-12-08T17:00:00.000Z',
          }),
        };
      }
      if (url.includes('/request-new')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            challengeId: 'ech_test_challenge_1234',
            newEmail: 'new@example.com',
            resendCooldownSeconds: 60,
            retryAfterSeconds: 60,
            expiresAt: '2026-12-08T17:00:00.000Z',
          }),
        };
      }
      if (url.includes('/confirm')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            user: {
              id: 'usr_1',
              email: 'new@example.com',
              name: 'Updated Name',
              status: 'active',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-12-08T17:00:00.000Z',
            },
            sessionRevoked: true,
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ challengeId: 'ech_test_challenge_1234', status: 'cancelled' }),
      };
    });

    const f = mockFetch as unknown as typeof fetch;
    const reqCur = await requestCurrentEmailChangeOtp(f);
    expect(reqCur.challengeId).toBe('ech_test_challenge_1234');
    const verCur = await verifyCurrentEmailChangeOtp(
      { challengeId: reqCur.challengeId, code: '123456' },
      f
    );
    expect(verCur.status).toBe('current_verified');
    const reqNew = await requestNewEmailChangeOtp(
      { challengeId: reqCur.challengeId, newEmail: 'new@example.com' },
      f
    );
    expect(reqNew.newEmail).toBe('new@example.com');
    const confirmed = await confirmEmailChange(
      { challengeId: reqCur.challengeId, newEmail: 'new@example.com', code: '654321' },
      f
    );
    expect(confirmed.sessionRevoked).toBe(true);
    expect(confirmed.user.email).toBe('new@example.com');
    const cancelled = await cancelEmailChange({ challengeId: reqCur.challengeId }, f);
    expect(cancelled.status).toBe('cancelled');
  });
});
